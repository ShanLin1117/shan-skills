#!/usr/bin/env node
// 協調者的狀態腳本：任務生命週期、sub session 回報、閘門、核准綁 SHA，全部經這支腳本寫入。
// 協調者不在自己的 context 裡記狀態，只讀這支腳本的輸出；換手時新協調者執行 status 就能接上。
//
// 狀態檔：<dir>/state.json（唯一事實來源）；每次寫入後重新產生 <dir>/state.md 給人看，不要手改。
// <dir> 慣例是 <草稿區>/coordinator。--scratch 指草稿區根目錄（預設 <dir> 的上一層），用來數待同步的票。
//
// 子指令（都要 --dir <dir>）：
//   init      --range <項目,項目…> [--mode auto|manual]            建立狀態檔；已存在就拒絕
//   add-item  --item <項目> --bars <S0,S1,…> [--slug <slug>] [--risk 高|中|低]
//   set-item  --item <項目> [--slug <slug>] [--risk 高|中|低]      風險只升不降
//   prepare   --item <項目>                                        前置批次完成（spec、風險、驗收清單都定了；有 S0 的要 S0 完成）
//   （前置批次期間只能派 S0：驗收棒的清單閘門由使用者在 S0 session 核可）
//   dispatch  --item <項目> --bar <S?> [--session <id>]           派出一棒
//   report    --item <項目> --bar <S?> --status done|failed|blocked
//             [--commit <sha>] [--stamp <印記路徑>] [--review <review 檔>] [--risk 高|中|低]
//             [--reason <失敗或卡住的原因>] [--todo <待使用者處理的事>]   sub session 收尾時寫
//   block     --item <項目> --reason <原因> --question <要問的問題> [--blocking]   等人裁決
//   unblock   --item <項目> --decision <裁決>
//   gate      --item <項目> --sha <commit>                         所有棒次完成，進項目閘門
//   approve   --item <項目> --sha <commit>                         使用者核准；SHA 要等於進閘門時的 SHA
//   check-approval --item <項目> [--repo <路徑>] [--ref <ref>]       比對核准的 SHA 與目前的 ref（預設 HEAD）
//   done      --item <項目>                                        使用者 push 之後
//   status    [--json]                                             印出狀態並重新產生 state.md
//   next                                                           依狀態給出下一步（確定性規則）
//
// 結束代碼：0 成功；1 狀態不允許這個動作（或 check-approval 不符）；2 用法錯誤。

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const RISK = { 低: 0, 中: 1, 高: 2 };
const BAR_FINAL = new Set(["done"]);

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
    opts[a.slice(2)] = v;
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

// 待同步 spec 的票：<草稿區>/<slug>/issues/*.md 有「## spec 修訂文字」且 Status 不是 resolved
function pendingSync(o, it) {
  if (!it.slug) return 0;
  const scratch = o.scratch || path.dirname(path.resolve(o.dir));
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
    if (s0?.status === "dispatched") return { action: "wait-report", item: id, bar: "S0", say: `前置批次：${id} S0 已派出，等回報（清單閘門在該 session 由使用者核可）` };
    if (s0 && ["failed", "blocked"].includes(s0.status)) return { action: "wait-human", item: id, bar: "S0", say: `前置批次：${id} S0 回報 ${s0.status}：${s0.reason || "（無原因）"}` };
  }
  const needS0 = unprepared.filter((id) => st.items[id].barState.S0?.status === "pending");
  if (needS0.length) return { action: "dispatch", item: needS0[0], bar: "S0", items: needS0, say: `前置批次：先跟使用者一次問完 ${unprepared.join("、")} 的 spec 核可與風險分級，再派 ${needS0[0]} S0` };
  if (unprepared.length) return { action: "prepare", items: unprepared, say: `前置批次：${unprepared.join("、")} 的 spec 核可、風險分級${order.some((id) => st.items[id].barState.S0) ? "、驗收清單" : ""}都定了就 prepare` };
  for (const id of order) {
    const it = st.items[id];
    if (it.status === "done") continue;
    if (it.block) {
      if (it.block.blocking) return { action: "wait-human", item: id, say: `${id} 等使用者裁決（擋住後續）：${it.block.question}` };
    }
    if (it.status === "gate" || it.status === "approved") {
      if (RISK[it.risk] === RISK["高"]) return { action: "wait-gate", item: id, say: `${id} 是高風險，項目閘門擋住後續：等使用者核准${it.status === "approved" ? "後 push" : ""}` };
      continue; // 中、低風險不擋，事後批次看
    }
    // 不擋工作的裁決照常派棒，累積到項目閘門再看
    const bars = it.bars;
    const running = bars.find((b) => it.barState[b].status === "dispatched");
    if (running) return { action: "wait-report", item: id, bar: running, say: `${id} ${running} 已派出，等回報` };
    const failed = bars.find((b) => ["failed", "blocked"].includes(it.barState[b].status));
    if (failed) return { action: "wait-human", item: id, bar: failed, say: `${id} ${failed} 回報 ${it.barState[failed].status}：${it.barState[failed].reason || "（無原因）"}，交使用者決定重派或處理` };
    const pending = bars.find((b) => it.barState[b].status === "pending");
    if (pending) {
      if (st.mode !== "auto" && bars.some((b) => it.barState[b].status === "done")) {
        return { action: "ask-continue", item: id, bar: pending, say: `手動模式：${id} 下一棒 ${pending}，問使用者要不要派` };
      }
      return { action: "dispatch", item: id, bar: pending, say: `派出 ${id} ${pending}` };
    }
    return { action: "gate", item: id, say: `${id} 所有棒次完成，以目前 HEAD 進項目閘門（gate --sha）` };
  }
  const gates = order.filter((id) => ["gate", "approved"].includes(st.items[id].status) || st.items[id].block);
  if (gates.length) return { action: "wait-gate", items: gates, say: `範圍內的棒次都跑完了；待使用者處理的閘門或裁決：${gates.join("、")}` };
  return { action: "finished", say: "範圍內的項目都完成了" };
}

function render(o, st) {
  const lines = [
    "# 協調者狀態",
    "",
    "> 由 `scripts/coord-state.mjs` 產生，不要手改。事實來源是同目錄的 `state.json`。",
    "",
    `- 模式：${st.mode === "auto" ? "自動" : "手動"}；範圍：${st.range.join("、")}`,
    `- 更新：${st.updated}`,
    `- 下一步：${nextAction(st).say}`,
    "",
    "| 項目 | slug | 風險 | 狀態 | 棒次 | 待同步 spec 的票 | 等人裁決 |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const id of st.range) {
    const it = st.items[id];
    if (!it) { lines.push(`| ${id} | — | — | 未登記 | — | — | — |`); continue; }
    const bars = it.bars.map((b) => `${b}:${it.barState[b].status}`).join(" ");
    const blk = it.block ? `${it.block.blocking ? "擋" : "不擋"}：${it.block.question}` : "—";
    lines.push(`| ${id} | ${it.slug || "—"} | ${it.risk} | ${it.status}${it.approval ? `（核准 ${it.approval.sha.slice(0, 8)}）` : ""} | ${bars} | ${pendingSync(o, it)} | ${blk} |`);
  }
  const reports = [];
  for (const id of st.range) {
    const it = st.items[id];
    if (!it) continue;
    for (const b of it.bars) {
      const r = it.barState[b];
      if (r.status === "pending") continue;
      reports.push(`- ${id} ${b}：${r.status}${r.commit ? `，commit ${r.commit}` : ""}${r.stamp ? `，印記 \`${r.stamp}\`` : ""}${r.review ? `，審查 \`${r.review}\`` : ""}${r.reason ? `，原因：${r.reason}` : ""}${r.todo ? `，待使用者：${r.todo}` : ""}`);
    }
  }
  if (reports.length) lines.push("", "## 回報", "", ...reports);
  lines.push("", "## 最近的狀態轉移", "", ...st.log.slice(-10).map((l) => `- ${l.at} ${l.item || ""}${l.bar ? ` ${l.bar}` : ""}：${l.event}${l.note ? `（${l.note}）` : ""}`), "");
  return lines.join("\n");
}

function touch(st) { st.updated = now(); }

const cmds = {
  init(o) {
    need(o, "dir", "range");
    if (existsSync(statePath(o))) die(1, `狀態檔已存在：${statePath(o)}`);
    const mode = o.mode || "manual";
    if (!["auto", "manual"].includes(mode)) usage("--mode 只能是 auto 或 manual");
    const range = o.range.split(",").map((s) => s.trim()).filter(Boolean);
    if (!range.length) usage("--range 是空的");
    const st = { version: 1, mode, range, items: {}, log: [], updated: now() };
    log(st, { event: "init", note: `${mode}，範圍 ${range.join("、")}` });
    save(o, st);
    console.log(`已建立 ${statePath(o)}`);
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
  },
  dispatch(o) {
    need(o, "item", "bar");
    const st = load(o), it = item(st, o.item), b = it.barState[o.bar];
    if (!b) die(1, `${o.item} 沒有棒次 ${o.bar}`);
    if (it.status === "planned" && o.bar !== "S0") die(1, `${o.item} 還沒完成前置批次（prepare）；前置批次只能派 S0`);
    if (it.block?.blocking) die(1, `${o.item} 正在等使用者裁決（擋住）：${it.block.question}`);
    if (!["pending", "failed", "blocked"].includes(b.status)) die(1, `${o.item} ${o.bar} 狀態是 ${b.status}，不能再派`);
    const prevIdx = it.bars.indexOf(o.bar) - 1;
    if (prevIdx >= 0 && !BAR_FINAL.has(it.barState[it.bars[prevIdx]].status)) die(1, `前一棒 ${it.bars[prevIdx]} 還沒完成`);
    it.barState[o.bar] = { status: "dispatched", session: o.session || "", dispatchedAt: now() };
    if (it.status !== "planned") it.status = "in_progress";
    log(st, { item: o.item, bar: o.bar, event: "dispatch", note: o.session || "" });
    touch(st); save(o, st);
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
      reason: o.reason || "", todo: o.todo || "", reportedAt: now(),
    };
    if (o.risk && RISK[o.risk] > RISK[it.risk]) {
      log(st, { item: o.item, bar: o.bar, event: "risk", note: `${it.risk} → ${o.risk}（實作中升級）` });
      it.risk = o.risk;
    }
    log(st, { item: o.item, bar: o.bar, event: `report ${o.status}`, note: o.commit || o.reason || "" });
    touch(st); save(o, st);
  },
  block(o) {
    need(o, "item", "reason", "question");
    const st = load(o), it = item(st, o.item);
    it.block = { reason: o.reason, question: o.question, blocking: !!o.blocking, at: now() };
    log(st, { item: o.item, event: o.blocking ? "block（擋）" : "block（不擋）", note: o.question });
    touch(st); save(o, st);
  },
  unblock(o) {
    need(o, "item", "decision");
    const st = load(o), it = item(st, o.item);
    if (!it.block) die(1, `${o.item} 沒有在等裁決`);
    log(st, { item: o.item, event: "unblock", note: o.decision });
    it.block = null;
    touch(st); save(o, st);
  },
  gate(o) {
    need(o, "item", "sha");
    if (!isSha(o.sha)) usage("--sha 不是 commit SHA");
    const st = load(o), it = item(st, o.item);
    const notDone = it.bars.filter((b) => it.barState[b].status !== "done");
    if (notDone.length) die(1, `${o.item} 還有棒次沒完成：${notDone.join("、")}`);
    it.status = "gate"; it.gateSha = o.sha; it.approval = null;
    log(st, { item: o.item, event: "gate", note: o.sha });
    touch(st); save(o, st);
  },
  approve(o) {
    need(o, "item", "sha");
    const st = load(o), it = item(st, o.item);
    if (it.status !== "gate") die(1, `${o.item} 狀態是 ${it.status}，不在項目閘門`);
    if (!o.sha.startsWith(it.gateSha) && !it.gateSha.startsWith(o.sha)) {
      die(1, `核准的 ${o.sha} 不是進閘門時的 ${it.gateSha}——之後有新 commit，要重新進閘門（gate）再核准`);
    }
    it.status = "approved"; it.approval = { sha: it.gateSha, at: now() };
    log(st, { item: o.item, event: "approve", note: it.gateSha });
    touch(st); save(o, st);
  },
  "check-approval"(o) {
    need(o, "item");
    const st = load(o), it = item(st, o.item);
    if (!it.approval) die(1, `${o.item} 沒有核准紀錄`);
    const r = spawnSync("git", ["-C", o.repo || ".", "rev-parse", "--verify", "-q", `${o.ref || "HEAD"}^{commit}`], { encoding: "utf8" });
    if (r.status !== 0) die(2, `解不開 ${o.ref || "HEAD"}`);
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
    it.status = "done";
    log(st, { item: o.item, event: "done" });
    touch(st); save(o, st);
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
