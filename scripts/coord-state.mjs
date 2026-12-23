#!/usr/bin/env node
// 協調者的狀態腳本：任務生命週期、sub session 回報、閘門、核准綁 SHA，全部經這支腳本寫入。
// 協調者不在自己的 context 裡記狀態，只讀這支腳本的輸出；換手時新協調者執行 status 就能接上。
//
// 狀態檔：<dir>/state.json（唯一事實來源）；每次寫入後重新產生 <dir>/state.md 給人看，不要手改。
// <dir> 慣例是 <草稿區>/coord/<範圍代號>，一個範圍一個目錄，不和其他用途的檔案混放。
// --scratch 指草稿區根目錄（預設往上找名為 .scratch 的目錄，找不到用 <dir> 的上一層），用來數待同步的票。
//
// 子指令（都要 --dir <dir>）：
//   init      --range <項目,項目…> [--mode auto|manual] [--coordinator <session id>] [--done-by remote|approval] [--final-review none|high|all]
//             建立狀態檔；已存在就拒絕。--done-by 是項目完成的依據（config I 節），預設 remote
//             --final-review 是項目總審（config K 節）：none 不做（預設）、high 只有高風險項目做、all 都做；實作棒不到 2 棒的項目一律不做
//   handoff   --to <session id> [--note <說明>]                    換手：記下新的現任協調者
//   add-item  --item <項目> --bars <S0,S1,…> [--slug <slug>] [--risk 高|中|低]
//   set-item  --item <項目> [--slug <slug>] [--risk 高|中|低]      風險只升不降
//   prepare   --item <項目>                                        前置批次完成（spec、風險、驗收清單都定了；有 S0 的要 S0 完成）
//   （前置批次期間只能派 S0：驗收棒的清單閘門由使用者在 S0 session 核可）
//   dispatch  --item <項目> --bar <S?> [--session <id>] [--branch <分支>] [--worktree <路徑>]   派出一棒
//             [--round <N>]   加跑第 N 輪審查：只對 done 的棒，N 是目前輪次加 1；前一輪的回報移進 rounds 保留。
//             該輪失敗後重派不帶 --round，沿用同一輪；項目進閘門後不能再加跑
//             --bar FINAL 是項目總審：所有棒次完成後才能派，之後的回報、加跑與一般棒次相同
//   skip-final --item <項目> --decision <使用者的裁決>             使用者同意這個項目不做總審，記進裁決清單
//   report    --item <項目> --bar <S?> --status done|failed|blocked
//             [--commit <sha>] [--stamp <印記路徑>] [--review <review 檔>] [--risk 高|中|低]
//             [--allow <印記核對要放行的路徑>]…（可重複） [--listed <列出級決策，例 AD1,AD3>]
//             [--findings <待使用者裁決的發現，例 F1,F3>] [--branch <分支>] [--worktree <路徑>]
//             [--reason <失敗或卡住的原因>] [--todo <其他待使用者處理的事>]   sub session 收尾時寫
//   block     --item <項目> --reason <原因> --question <要問的問題> [--blocking]   等人裁決
//   unblock   --item <項目> --decision <裁決>                      裁決記進該項目的裁決清單
//   decide    --item <項目> --question <問題> --decision <裁決>     記一筆沒有先 block 的裁決（例如基底分支、發現的範圍）
//   gate      --item <項目> --sha <commit>                         所有棒次完成，進項目閘門
//   approve   --item <項目> --sha <commit>                         使用者核准；SHA 要等於進閘門時的 SHA
//   check-approval --item <項目> [--repo <路徑>] [--ref <ref>]       比對核准的 SHA 與目前的 ref（預設 HEAD；repo 預設該項目的 worktree）
//   done      --item <項目> [--repo <路徑>] [--remote <名稱>] [--branch <分支>]
//             使用者 push 之後：以 git ls-remote 確認遠端分支的 SHA 等於核准的 SHA 才標完成
//             （repo、分支預設為該項目記下的 worktree 與分支；遠端預設 origin；連不上遠端就拒絕）
//             範圍以 --done-by approval 建立時（沒有 remote 的專案）：改比對本機分支的 SHA 等於核准的 SHA
//   status    [--json]                                             印出狀態並重新產生 state.md
//   next                                                           依狀態給出下一步（確定性規則）；
//             stopped 為 true 表示範圍內的工作停下、等使用者，協調者要推播一次
//
// 寫入的子指令成功時都印一行結果。
// 結束代碼：0 成功；1 狀態不允許這個動作（或 check-approval 不符）；2 用法錯誤。

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const RISK = { 低: 0, 中: 1, 高: 2 };
const BAR_FINAL = new Set(["done"]);
// 項目完成的依據：remote（遠端分支等於核准的 SHA）或 approval（使用者核准即可）；舊狀態檔沒有這個欄位，視為 remote
const byApproval = (st) => st.doneBy === "approval";
// 項目總審：所有棒次完成後、進閘門前，對整個項目再審一次。派出時才把 FINAL 加進棒次，
// 風險才能取實作中升級後的等級。舊狀態檔沒有 finalReview 欄位，視為 none
const FINAL = "FINAL";
const FINAL_REVIEW = { none: "不做", high: "高風險", all: "全部" };
function needsFinal(st, it) {
  const policy = st.finalReview || "none";
  if (policy === "none" || it.finalSkipped) return false;
  if (it.bars.filter((b) => b !== "S0" && b !== FINAL).length < 2) return false; // 單棒的審查已經看過整個項目
  return policy === "all" || RISK[it.risk] === RISK["高"];
}
const finalMissing = (st, it) => needsFinal(st, it) && !it.bars.includes(FINAL);
const unfinished = (it) => it.bars.filter((b) => !BAR_FINAL.has(it.barState[b].status));
// 棒次目前是第幾輪審查；第 1 輪與舊狀態檔沒有 round 欄位
const roundOf = (b) => b.round || 1;
const roundLabel = (b) => (roundOf(b) > 1 ? ` 第 ${roundOf(b)} 輪審查` : "");

function die(code, msg) {
  console.error(`coord-state：${msg}`);
  process.exit(code);
}
const usage = (msg) => die(2, msg);

function parseArgs(argv) {
  const opts = {};
  const flags = new Set(["--blocking", "--json"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) usage(`多出的參數 ${a}`);
    if (flags.has(a)) { opts[a.slice(2)] = true; continue; }
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) usage(`${a} 缺值`);
    if (a === "--allow") (opts.allow ||= []).push(v);
    else opts[a.slice(2)] = v;
    i++;
  }
  return opts;
}
const need = (o, ...keys) => { for (const k of keys) if (!o[k]) usage(`缺 --${k}`); };
const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

function statePath(o) { need(o, "dir"); return path.join(o.dir, "state.json"); }
function load(o) {
  const p = statePath(o);
  if (!existsSync(p)) die(1, `找不到狀態檔 ${p}，先執行 init`);
  return JSON.parse(readFileSync(p, "utf8"));
}
function save(o, st) {
  mkdirSync(o.dir, { recursive: true });
  const p = statePath(o), tmp = p + ".tmp";
  writeFileSync(tmp, JSON.stringify(st, null, 2) + "\n");
  renameSync(tmp, p);
  writeFileSync(path.join(o.dir, "state.md"), render(o, st));
}
function item(st, id) {
  const it = st.items[id];
  if (!it) die(1, `沒有項目 ${id}（先 add-item）`);
  return it;
}
function log(st, entry) { st.log.push({ at: now(), ...entry }); }
function checkRisk(r) { if (r !== undefined && !(r in RISK)) usage(`風險只能是 高／中／低，收到 ${r}`); }
const isSha = (s) => /^[0-9a-f]{7,40}$/i.test(s);

function scratchRoot(dir) {
  let d = path.resolve(dir);
  while (path.dirname(d) !== d) {
    if (path.basename(d) === ".scratch") return d;
    d = path.dirname(d);
  }
  return path.dirname(path.resolve(dir));
}
const say = (msg) => console.log(msg);
const list = (s) => (s || "").split(",").map((x) => x.trim()).filter(Boolean);
function git(repo, ...args) {
  return spawnSync("git", ["-C", repo, ...args], { encoding: "utf8" });
}

// 待同步 spec 的票：<草稿區>/<slug>/issues/*.md 有「## spec 修訂文字」且 Status 不是 resolved
function pendingSync(o, it) {
  if (!it.slug) return 0;
  const scratch = o.scratch || scratchRoot(o.dir);
  const dir = path.join(scratch, it.slug, "issues");
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".md")) continue;
    const t = readFileSync(path.join(dir, f), "utf8");
    const status = (t.match(/^Status:\s*(\S+)/m) || [])[1] || "";
    if (/^## spec 修訂文字/m.test(t) && status !== "resolved") n++;
  }
  return n;
}

// 下一步：確定性規則，協調者照做，不在 context 裡自己推
function nextAction(st) {
  const order = st.range.filter((id) => st.items[id]);
  const missing = st.range.filter((id) => !st.items[id]);
  if (missing.length) return { action: "add-items", say: `範圍內還沒登記的項目：${missing.join("、")}，先 add-item` };
  // 前置批次：spec 核可與風險分級先一次問完；有 S0（驗收棒）的項目在前置批次跑完 S0（清單閘門由使用者在 S0 session 核可）
  const unprepared = order.filter((id) => st.items[id].status === "planned");
  for (const id of unprepared) {
    const s0 = st.items[id].barState.S0;
    if (s0?.status === "dispatched") return { action: "wait-report", item: id, bar: "S0", say: `前置批次：${id} S0${roundLabel(s0)} 已派出，等回報（清單閘門在該 session 由使用者核可）` };
    if (s0 && ["failed", "blocked"].includes(s0.status)) return { action: "wait-human", stopped: true, item: id, bar: "S0", say: `前置批次：${id} S0${roundLabel(s0)} 回報 ${s0.status}：${s0.reason || "（無原因）"}` };
  }
  const needS0 = unprepared.filter((id) => st.items[id].barState.S0?.status === "pending");
  if (needS0.length) return { action: "dispatch", item: needS0[0], bar: "S0", items: needS0, say: `前置批次：先跟使用者一次問完 ${unprepared.join("、")} 的 spec 核可與風險分級，再派 ${needS0[0]} S0` };
  if (unprepared.length) return { action: "prepare", items: unprepared, say: `前置批次：${unprepared.join("、")} 的 spec 核可、風險分級${order.some((id) => st.items[id].barState.S0) ? "、驗收清單" : ""}都定了就 prepare` };
  for (const id of order) {
    const it = st.items[id];
    if (it.status === "done") continue;
    if (it.block) {
      if (it.block.blocking) return { action: "wait-human", stopped: true, item: id, say: `${id} 等使用者裁決（擋住後續）：${it.block.question}` };
    }
    if (it.status === "approved" && byApproval(st)) return { action: "done", item: id, say: `${id} 已核准 ${it.approval.sha.slice(0, 8)}，本範圍以使用者核准為完成依據：直接 done` };
    // 進閘門後才升為高風險也要補做，所以排在閘門判斷之前
    if (it.status !== "approved" && finalMissing(st, it) && !unfinished(it).length) {
      if (st.mode !== "auto") return { action: "ask-continue", stopped: true, item: id, bar: FINAL, say: `手動模式：${id} 所有棒次完成，下一步是項目總審（FINAL），問使用者要不要派` };
      return { action: "dispatch", item: id, bar: FINAL, say: `${id} 所有棒次完成，進閘門前派出項目總審（FINAL）` };
    }
    if (it.status === "gate" || it.status === "approved") {
      if (RISK[it.risk] === RISK["高"]) {
        return it.status === "approved"
          ? { action: "wait-push", stopped: true, item: id, say: `${id} 是高風險，擋住後續：已核准 ${it.approval.sha.slice(0, 8)}，等使用者 push 後 done` }
          : { action: "wait-gate", stopped: true, item: id, say: `${id} 是高風險，項目閘門擋住後續：等使用者核准` };
      }
      continue; // 中、低風險不擋，事後批次看
    }
    // 不擋工作的裁決照常派棒，累積到項目閘門再看
    const bars = it.bars;
    const running = bars.find((b) => it.barState[b].status === "dispatched");
    if (running) return { action: "wait-report", item: id, bar: running, say: `${id} ${running}${roundLabel(it.barState[running])} 已派出，等回報` };
    const failed = bars.find((b) => ["failed", "blocked"].includes(it.barState[b].status));
    if (failed) return { action: "wait-human", stopped: true, item: id, bar: failed, say: `${id} ${failed}${roundLabel(it.barState[failed])} 回報 ${it.barState[failed].status}：${it.barState[failed].reason || "（無原因）"}，交使用者決定重派或處理` };
    const pending = bars.find((b) => it.barState[b].status === "pending");
    if (pending) {
      if (st.mode !== "auto" && bars.some((b) => it.barState[b].status === "done")) {
        return { action: "ask-continue", stopped: true, item: id, bar: pending, say: `手動模式：${id} 下一棒 ${pending}，問使用者要不要派` };
      }
      return { action: "dispatch", item: id, bar: pending, say: `派出 ${id} ${pending}` };
    }
    return { action: "gate", item: id, say: `${id} 所有棒次完成，以目前 HEAD 進項目閘門（gate --sha）` };
  }
  const toApprove = order.filter((id) => st.items[id].status === "gate");
  const toPush = order.filter((id) => st.items[id].status === "approved");
  const toDecide = order.filter((id) => st.items[id].block);
  if (toApprove.length || toPush.length || toDecide.length) {
    const parts = [];
    if (toApprove.length) parts.push(`待核准：${toApprove.join("、")}`);
    if (toPush.length) parts.push(`已核准、待 push 後 done：${toPush.map((id) => `${id}（${st.items[id].approval.sha.slice(0, 8)}）`).join("、")}`);
    if (toDecide.length) parts.push(`待裁決：${toDecide.join("、")}`);
    const action = toApprove.length ? "wait-gate" : toPush.length ? "wait-push" : "wait-human";
    return { action, stopped: true, items: [...new Set([...toApprove, ...toPush, ...toDecide])], say: `範圍內的棒次都跑完了；${parts.join("；")}` };
  }
  return { action: "finished", stopped: true, say: "範圍內的項目都完成了" };
}

function render(o, st) {
  const lines = [
    "# 協調者狀態",
    "",
    "> 由 `scripts/coord-state.mjs` 產生，不要手改。事實來源是同目錄的 `state.json`。",
    "",
    `- 模式：${st.mode === "auto" ? "自動" : "手動"}；範圍：${st.range.join("、")}；完成依據：${byApproval(st) ? "使用者核准" : "遠端 SHA"}${(st.finalReview || "none") === "none" ? "" : `；項目總審：${FINAL_REVIEW[st.finalReview]}`}`,
    `- 現任協調者：${coordinatorLine(st)}`,
    `- 更新：${st.updated}`,
    `- 下一步：${nextAction(st).say}`,
    "",
    "| 項目 | slug | 風險 | 狀態 | 棒次 | 待同步 spec 的票 | 等人裁決 |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const id of st.range) {
    const it = st.items[id];
    if (!it) { lines.push(`| ${id} | — | — | 未登記 | — | — | — |`); continue; }
    const bars = it.bars.map((b) => `${b}:${it.barState[b].status}${roundOf(it.barState[b]) > 1 ? `（第 ${roundOf(it.barState[b])} 輪）` : ""}`).join(" ");
    const blk = it.block ? `${it.block.blocking ? "擋" : "不擋"}：${it.block.question}` : "—";
    lines.push(`| ${id} | ${it.slug || "—"} | ${it.risk} | ${it.status}${it.approval ? `（核准 ${it.approval.sha.slice(0, 8)}）` : ""} | ${bars} | ${pendingSync(o, it)} | ${blk} |`);
  }
  const reports = [];
  for (const id of st.range) {
    const it = st.items[id];
    if (!it) continue;
    for (const b of it.finalSkipped && it.barState[FINAL] ? [...it.bars, FINAL] : it.bars) {
      const cur = it.barState[b];
      if (cur.status === "pending") continue;
      const all = [...(cur.rounds || []), cur];
      for (const r of all) reports.push(`- ${id} ${b}${all.length > 1 ? ` 第 ${roundOf(r)} 輪` : ""}：${r.status}${r.commit ? `，commit ${r.commit}` : ""}${r.stamp ? `，印記 \`${r.stamp}\`` : ""}${r.allow?.length ? `，放行 ${r.allow.map((a) => `\`${a}\``).join(" ")}` : ""}${r.review ? `，審查 \`${r.review}\`` : ""}${r.listed ? `，列出級決策 ${r.listed}` : ""}${r.findings ? `，待裁決的發現 ${r.findings}` : ""}${r.reason ? `，原因：${r.reason}` : ""}${r.todo ? `，待使用者：${r.todo}` : ""}`);
    }
  }
  if (reports.length) lines.push("", "## 回報", "", ...reports);
  const places = st.range.filter((id) => st.items[id]?.branch || st.items[id]?.worktree)
    .map((id) => `- ${id}：分支 ${st.items[id].branch || "—"}，worktree \`${st.items[id].worktree || "—"}\``);
  if (places.length) lines.push("", "## 各項目的分支與 worktree", "", ...places);
  const decisions = st.range.flatMap((id) => (st.items[id]?.decisions || []).map((d) => `- ${id}（${d.at}）${d.question}→ ${d.decision}`));
  if (decisions.length) lines.push("", "## 裁決", "", ...decisions);
  lines.push("", "## 最近的狀態轉移", "", ...st.log.slice(-10).map((l) => `- ${l.at} ${l.item || ""}${l.bar ? ` ${l.bar}` : ""}：${l.event}${l.note ? `（${l.note}）` : ""}`), "");
  return lines.join("\n");
}

function touch(st) { st.updated = now(); }
function coordinatorLine(st) {
  const c = st.coordinators || [];
  if (!c.length) return "未記錄（換手時以 handoff --to 記下）";
  const cur = c[c.length - 1];
  return `#${c.length} ${cur.id || "（id 未知）"}（${cur.at} 起${cur.note ? `，${cur.note}` : ""}）`;
}
function place(it, o) {
  if (o.branch) it.branch = o.branch;
  if (o.worktree) it.worktree = path.resolve(o.worktree);
}

const cmds = {
  init(o) {
    need(o, "dir", "range");
    if (existsSync(statePath(o))) die(1, `狀態檔已存在：${statePath(o)}`);
    const mode = o.mode || "manual";
    if (!["auto", "manual"].includes(mode)) usage("--mode 只能是 auto 或 manual");
    const doneBy = o["done-by"] || "remote";
    if (!["remote", "approval"].includes(doneBy)) usage("--done-by 只能是 remote 或 approval");
    const finalReview = o["final-review"] || "none";
    if (!Object.hasOwn(FINAL_REVIEW, finalReview)) usage("--final-review 只能是 none、high 或 all");
    const range = o.range.split(",").map((s) => s.trim()).filter(Boolean);
    if (!range.length) usage("--range 是空的");
    const others = existsSync(o.dir) ? readdirSync(o.dir).filter((f) => !/^state\.(json|md)(\.tmp)?$/.test(f)) : [];
    const st = { version: 1, mode, doneBy, finalReview, range, items: {}, coordinators: [{ id: o.coordinator || "", at: now() }], log: [], updated: now() };
    log(st, { event: "init", note: `${mode}，範圍 ${range.join("、")}` });
    save(o, st);
    say(`已建立 ${statePath(o)}`);
    if (others.length) say(`提醒：狀態目錄裡已有其他檔案（${others.slice(0, 5).join("、")}${others.length > 5 ? "…" : ""}）。慣例是一個範圍一個目錄 <草稿區>/coord/<範圍代號>，別和其他用途的檔案混放，以免接手的協調者誤讀`);
  },
  handoff(o) {
    need(o, "to");
    const st = load(o);
    (st.coordinators ||= []).push({ id: o.to, at: now(), note: o.note || "" });
    log(st, { event: "handoff", note: `協調者 #${st.coordinators.length} ${o.to}` });
    touch(st); save(o, st);
    say(`現任協調者：#${st.coordinators.length} ${o.to}`);
  },
  "add-item"(o) {
    need(o, "item", "bars"); checkRisk(o.risk);
    const st = load(o);
    if (st.items[o.item]) die(1, `項目 ${o.item} 已登記`);
    if (!st.range.includes(o.item)) die(1, `${o.item} 不在範圍 ${st.range.join("、")} 內`);
    const bars = o.bars.split(",").map((s) => s.trim()).filter(Boolean);
    if (!bars.length || bars.some((b) => !/^S\d+$/.test(b))) usage("--bars 要是 S0,S1,… 這種格式");
    st.items[o.item] = {
      slug: o.slug || "", risk: o.risk || "中", status: "planned", bars,
      barState: Object.fromEntries(bars.map((b) => [b, { status: "pending" }])),
      block: null, gateSha: null, approval: null,
    };
    log(st, { item: o.item, event: "add-item", note: `棒次 ${bars.join(",")}，風險 ${st.items[o.item].risk}` });
    touch(st); save(o, st);
    say(`${o.item}：已登記，棒次 ${bars.join(",")}，風險 ${st.items[o.item].risk}`);
  },
  "set-item"(o) {
    need(o, "item"); checkRisk(o.risk);
    const st = load(o), it = item(st, o.item);
    if (o.slug) it.slug = o.slug;
    if (o.risk) {
      if (RISK[o.risk] < RISK[it.risk]) die(1, `風險只升不降：${o.item} 目前 ${it.risk}，不能改成 ${o.risk}`);
      if (o.risk !== it.risk) log(st, { item: o.item, event: "risk", note: `${it.risk} → ${o.risk}` });
      it.risk = o.risk;
    }
    touch(st); save(o, st);
    say(`${o.item}：slug ${it.slug || "—"}，風險 ${it.risk}`);
  },
  prepare(o) {
    need(o, "item");
    const st = load(o), it = item(st, o.item);
    if (it.status !== "planned") die(1, `${o.item} 狀態是 ${it.status}，不是 planned`);
    const s0 = it.barState.S0;
    if (s0 && s0.status !== "done") die(1, `${o.item} 的 S0（驗收棒）還沒完成，驗收清單沒定不能結束前置批次`);
    it.status = "ready";
    log(st, { item: o.item, event: "prepare", note: "前置批次完成" });
    touch(st); save(o, st);
    say(`${o.item}：前置批次完成（ready）`);
  },
  dispatch(o) {
    need(o, "item", "bar");
    const st = load(o), it = item(st, o.item);
    if (o.bar === FINAL && !it.bars.includes(FINAL)) {
      if (!needsFinal(st, it)) die(1, `${o.item} 不做項目總審（設定：${FINAL_REVIEW[st.finalReview || "none"]}，風險 ${it.risk}，棒次 ${it.bars.join(",")}${it.finalSkipped ? "，使用者已同意跳過" : ""}）`);
      if (["approved", "done"].includes(it.status)) die(1, `${o.item} 狀態是 ${it.status}，不能再派項目總審`);
      const rest = unfinished(it);
      if (rest.length) die(1, `${o.item} 還有棒次沒完成：${rest.join("、")}，項目總審要等全部棒次做完`);
      it.bars.push(FINAL);
      it.barState[FINAL] = { status: "pending" };
    }
    const b = it.barState[o.bar];
    if (!b || !it.bars.includes(o.bar)) die(1, `${o.item} 沒有棒次 ${o.bar}`);
    if (it.status === "planned" && o.bar !== "S0") die(1, `${o.item} 還沒完成前置批次（prepare）；前置批次只能派 S0`);
    if (it.block?.blocking) die(1, `${o.item} 正在等使用者裁決（擋住）：${it.block.question}`);
    let round = roundOf(b), rounds = b.rounds || [];
    if (o.round !== undefined) {
      if (!/^\d+$/.test(o.round) || Number(o.round) < 2) usage("--round 要是 2 以上的整數");
      if (["gate", "approved", "done"].includes(it.status)) die(1, `${o.item} 狀態是 ${it.status}，進閘門後不能再加跑審查`);
      if (o.bar !== FINAL && it.bars.includes(FINAL)) die(1, `${o.item} 已派過項目總審，不能再加跑單棒審查；要複查用 --bar FINAL --round`);
      if (b.status !== "done") die(1, `${o.item} ${o.bar} 狀態是 ${b.status}，--round 只用在已完成的棒${["failed", "blocked"].includes(b.status) ? "；重派失敗或卡住的棒不帶 --round，會沿用同一輪" : ""}`);
      if (Number(o.round) !== round + 1) die(1, `${o.item} ${o.bar} 目前是第 ${round} 輪，下一輪只能是 --round ${round + 1}`);
      const running = it.bars.find((x) => it.barState[x].status === "dispatched");
      if (running) die(1, `${o.item} ${running} 還在跑，等它回報再加跑審查`);
      const { rounds: _, ...prev } = b;
      rounds = [...rounds, { ...prev, round }];
      round += 1;
    } else if (!["pending", "failed", "blocked"].includes(b.status)) {
      die(1, `${o.item} ${o.bar} 狀態是 ${b.status}，不能再派${b.status === "done" ? `；要加跑審查用 --round ${round + 1}` : ""}`);
    }
    const prevIdx = it.bars.indexOf(o.bar) - 1;
    if (prevIdx >= 0 && !BAR_FINAL.has(it.barState[it.bars[prevIdx]].status)) die(1, `前一棒 ${it.bars[prevIdx]} 還沒完成`);
    it.barState[o.bar] = { status: "dispatched", session: o.session || "", dispatchedAt: now(), ...(round > 1 ? { round, rounds } : {}) };
    if (it.status !== "planned") it.status = "in_progress";
    place(it, o);
    log(st, { item: o.item, bar: o.bar, event: `dispatch${roundLabel(it.barState[o.bar])}`, note: o.session || "" });
    touch(st); save(o, st);
    say(`${o.item} ${o.bar}${roundLabel(it.barState[o.bar])}：已派出${o.session ? `（${o.session}）` : ""}`);
  },
  report(o) {
    need(o, "item", "bar", "status"); checkRisk(o.risk);
    if (!["done", "failed", "blocked"].includes(o.status)) usage("--status 只能是 done、failed、blocked");
    const st = load(o), it = item(st, o.item), b = it.barState[o.bar];
    if (!b) die(1, `${o.item} 沒有棒次 ${o.bar}`);
    if (b.status !== "dispatched") die(1, `${o.item} ${o.bar} 狀態是 ${b.status}，沒有派出就不能回報`);
    if (o.status === "done") {
      if (!o.commit || !isSha(o.commit)) die(1, "done 要附 --commit <sha>");
      if (!o.stamp) die(1, "done 要附 --stamp <印記路徑>：沒有驗證印記的完成不算完成");
      if (!o.review) die(1, "done 要附 --review <review 檔>：審查沒有跑完不算完成");
    } else if (!o.reason) die(1, `${o.status} 要附 --reason`);
    it.barState[o.bar] = {
      ...b, status: o.status, commit: o.commit || "", stamp: o.stamp || "", review: o.review || "",
      reason: o.reason || "", todo: o.todo || "", allow: o.allow || [], listed: list(o.listed).join(","),
      findings: list(o.findings).join(","), reportedAt: now(),
    };
    place(it, o);
    if (o.risk && RISK[o.risk] > RISK[it.risk]) {
      log(st, { item: o.item, bar: o.bar, event: "risk", note: `${it.risk} → ${o.risk}（實作中升級）` });
      it.risk = o.risk;
    }
    log(st, { item: o.item, bar: o.bar, event: `report${roundLabel(b)} ${o.status}`, note: o.commit || o.reason || "" });
    touch(st); save(o, st);
    say(`${o.item} ${o.bar}${roundLabel(b)}：回報 ${o.status}${o.commit ? ` ${o.commit}` : ""}，已記錄`);
  },
  block(o) {
    need(o, "item", "reason", "question");
    const st = load(o), it = item(st, o.item);
    it.block = { reason: o.reason, question: o.question, blocking: !!o.blocking, at: now() };
    log(st, { item: o.item, event: o.blocking ? "block（擋）" : "block（不擋）", note: o.question });
    touch(st); save(o, st);
    say(`${o.item}：等使用者裁決（${o.blocking ? "擋住後續" : "不擋"}）`);
  },
  unblock(o) {
    need(o, "item", "decision");
    const st = load(o), it = item(st, o.item);
    if (!it.block) die(1, `${o.item} 沒有在等裁決；沒有先 block 的裁決用 decide 記`);
    (it.decisions ||= []).push({ question: it.block.question, decision: o.decision, at: now() });
    log(st, { item: o.item, event: "unblock", note: o.decision });
    it.block = null;
    touch(st); save(o, st);
    say(`${o.item}：裁決已記錄，解除等待`);
  },
  decide(o) {
    need(o, "item", "question", "decision");
    const st = load(o), it = item(st, o.item);
    (it.decisions ||= []).push({ question: o.question, decision: o.decision, at: now() });
    log(st, { item: o.item, event: "decide", note: `${o.question} → ${o.decision}` });
    touch(st); save(o, st);
    say(`${o.item}：裁決已記錄`);
  },
  "skip-final"(o) {
    need(o, "item", "decision");
    const st = load(o), it = item(st, o.item);
    if (["approved", "done"].includes(it.status)) die(1, `${o.item} 狀態是 ${it.status}，不能再改項目總審`);
    if (!needsFinal(st, it)) die(1, `${o.item} 本來就不做項目總審，不必跳過`);
    const f = it.bars.includes(FINAL) ? it.barState[FINAL] : null;
    if (f && ["dispatched", "done"].includes(f.status)) die(1, `${o.item} 的項目總審狀態是 ${f.status}，不能跳過`);
    it.finalSkipped = true;
    it.bars = it.bars.filter((x) => x !== FINAL); // 失敗或卡住的回報仍留在 barState
    const question = `跳過項目總審${f ? `（FINAL${roundLabel(f)} 回報 ${f.status}：${f.reason}${f.commit ? `，commit ${f.commit}` : ""}）` : ""}`;
    (it.decisions ||= []).push({ question, decision: o.decision, at: now() });
    log(st, { item: o.item, event: "skip-final", note: o.decision });
    touch(st); save(o, st);
    say(`${o.item}：不做項目總審，裁決已記錄`);
  },
  gate(o) {
    need(o, "item", "sha");
    if (!isSha(o.sha)) usage("--sha 不是 commit SHA");
    const st = load(o), it = item(st, o.item);
    const notDone = unfinished(it);
    if (notDone.length) die(1, `${o.item} 還有棒次沒完成：${notDone.join("、")}`);
    if (it.status === "done") die(1, `${o.item} 已完成，不能再進閘門`);
    if (finalMissing(st, it)) die(1, `${o.item} 還沒做項目總審：先 dispatch --bar FINAL；使用者同意不做就 skip-final`);
    if (it.status === "gate" && it.gateSha === o.sha) { say(`${o.item}：已在閘門（${o.sha}），不重複記錄`); return; }
    it.status = "gate"; it.gateSha = o.sha; it.approval = null;
    log(st, { item: o.item, event: "gate", note: o.sha });
    touch(st); save(o, st);
    say(`${o.item}：進閘門 ${o.sha}`);
  },
  approve(o) {
    need(o, "item", "sha");
    const st = load(o), it = item(st, o.item);
    if (it.status !== "gate") die(1, `${o.item} 狀態是 ${it.status}，不在項目閘門`);
    if (finalMissing(st, it)) die(1, `${o.item} 進閘門後升為高風險，要先做項目總審：dispatch --bar FINAL；使用者同意不做就 skip-final`);
    if (!o.sha.startsWith(it.gateSha) && !it.gateSha.startsWith(o.sha)) {
      die(1, `核准的 ${o.sha} 不是進閘門時的 ${it.gateSha}。要核准別的 commit，先以它重新進閘門（gate）`);
    }
    it.status = "approved"; it.approval = { sha: it.gateSha, at: now() };
    log(st, { item: o.item, event: "approve", note: it.gateSha });
    touch(st); save(o, st);
    say(`${o.item}：核准 ${it.gateSha}，${byApproval(st) ? "接著 done" : "push 前先 check-approval"}`);
  },
  "check-approval"(o) {
    need(o, "item");
    const st = load(o), it = item(st, o.item);
    if (!it.approval) die(1, `${o.item} 沒有核准紀錄`);
    const repo = o.repo || it.worktree || ".";
    const r = git(repo, "rev-parse", "--verify", "-q", `${o.ref || "HEAD"}^{commit}`);
    if (r.status !== 0) die(2, `在 ${repo} 解不開 ${o.ref || "HEAD"}`);
    const head = r.stdout.trim();
    if (!head.startsWith(it.approval.sha) && !it.approval.sha.startsWith(head)) {
      console.log(`不符：核准的是 ${it.approval.sha}，目前 ${o.ref || "HEAD"} 是 ${head}。核准作廢，重新進閘門。`);
      process.exit(1);
    }
    console.log(`相符：${head} 就是核准的 commit`);
  },
  done(o) {
    need(o, "item");
    const st = load(o), it = item(st, o.item);
    if (it.status !== "approved") die(1, `${o.item} 狀態是 ${it.status}，沒有核准就不能標完成`);
    const repo = o.repo || it.worktree;
    if (!repo) usage(`${o.item} 沒有記下 worktree，要給 --repo`);
    let branch = o.branch || it.branch;
    if (!branch) {
      const b = git(repo, "symbolic-ref", "--short", "-q", "HEAD");
      if (b.status !== 0) usage(`${repo} 不在分支上，要給 --branch`);
      branch = b.stdout.trim();
    }
    if (byApproval(st)) {
      const h = git(repo, "rev-parse", "--verify", "-q", `refs/heads/${branch}^{commit}`);
      if (h.status !== 0) die(1, `在 ${repo} 找不到本機分支 ${branch}——不標完成`);
      const local = h.stdout.trim();
      if (!local.startsWith(it.approval.sha) && !it.approval.sha.startsWith(local)) {
        die(1, `本機分支 ${branch} 是 ${local}，核准的是 ${it.approval.sha}——不一致，不標完成（核准後又有新 commit 就重新進閘門）`);
      }
      it.status = "done";
      log(st, { item: o.item, event: "done", note: `依使用者核准，本機 ${branch} ${local.slice(0, 8)}，未比對遠端` });
      touch(st); save(o, st);
      say(`${o.item}：完成（依使用者核准，本機分支 ${branch} 是核准的 ${local.slice(0, 8)}，未比對遠端）`);
      return;
    }
    const remote = o.remote || "origin";
    const r = git(repo, "ls-remote", "--exit-code", remote, `refs/heads/${branch}`);
    if (r.status === 2) die(1, `遠端 ${remote} 沒有分支 ${branch}——還沒 push，不標完成`);
    if (r.status !== 0) die(1, `無法確認遠端 ${remote} 的 ${branch}（${(r.stderr || "").trim().split("\n").pop() || `git 結束代碼 ${r.status}`}）——不標完成，稍後重試`);
    const remoteSha = r.stdout.trim().split(/\s+/)[0];
    if (!remoteSha.startsWith(it.approval.sha) && !it.approval.sha.startsWith(remoteSha)) {
      die(1, `遠端 ${remote}/${branch} 是 ${remoteSha}，核准的是 ${it.approval.sha}——不一致，不標完成（push 了未核准的 commit 就重新進閘門）`);
    }
    it.status = "done";
    log(st, { item: o.item, event: "done", note: `${remote}/${branch} ${remoteSha.slice(0, 8)}` });
    touch(st); save(o, st);
    say(`${o.item}：完成（遠端 ${remote}/${branch} 是核准的 ${remoteSha.slice(0, 8)}）`);
  },
  status(o) {
    const st = load(o);
    save(o, st);
    if (o.json) console.log(JSON.stringify({ ...st, next: nextAction(st) }, null, 2));
    else console.log(render(o, st));
  },
  next(o) {
    const st = load(o);
    const n = nextAction(st);
    console.log(n.say);
    console.log(JSON.stringify(n));
  },
};

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || !cmds[cmd]) usage(cmd ? `不認得的子指令 ${cmd}` : "缺子指令（init、add-item、dispatch、report、gate、approve、status、next…）");
cmds[cmd](parseArgs(rest));
