// 協調者狀態腳本測試：在暫存目錄建狀態檔，驗證生命週期、回報欄位、閘門、核准綁 SHA 與下一步規則。執行：node tests/coord-state-test.mjs
import { execFile, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "coord-state.mjs");
const SB = path.join(os.tmpdir(), `shan-coord-sandbox-${process.pid}`);
process.on("exit", () => rmSync(SB, { recursive: true, force: true }));
rmSync(SB, { recursive: true, force: true });
const SCRATCH = path.join(SB, ".scratch"), DIR = path.join(SCRATCH, "coordinator");
mkdirSync(SCRATCH, { recursive: true });

let fails = 0;
const expect = (name, ok, detail = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
};
const run = (...args) => spawnSync("node", [SCRIPT, args[0], "--dir", DIR, ...args.slice(1)], { encoding: "utf8" });
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;
const next = () => { const r = run("next"); return JSON.parse(r.stdout.trim().split("\n").pop()); };
const state = () => JSON.parse(readFileSync(path.join(DIR, "state.json"), "utf8"));

// 給 check-approval 用的 git 沙盒
const GIT = path.join(SB, "repo");
mkdirSync(GIT, { recursive: true });
const git = (...a) => spawnSync("git", ["-C", GIT, ...a], { encoding: "utf8" });
git("init", "-q", "-b", "main");
git("config", "user.name", "coord-test"); git("config", "user.email", "coord-test@example.invalid");
git("config", "core.hooksPath", "/dev/null");
git("commit", "-q", "--allow-empty", "-m", "base");
const head = () => git("rev-parse", "HEAD").stdout.trim();
// 給 done 確認遠端用的 bare repo
const REMOTE = path.join(SB, "remote.git");
spawnSync("git", ["init", "-q", "--bare", REMOTE]);
git("remote", "add", "origin", REMOTE);

// 1. 建立
let r = run("init", "--range", "M-01,M-02", "--mode", "auto");
expect("init 成功並產生 state.md", r.status === 0 && existsSync(path.join(DIR, "state.md")), show(r));
expect("init 在空目錄不提醒", !/提醒/.test(r.stdout), show(r));
r = run("init", "--range", "M-01");
expect("狀態檔已存在時 init 拒絕（1）", r.status === 1, show(r));
r = run("add-item", "--item", "M-09", "--bars", "S1");
expect("範圍外的項目拒絕", r.status === 1, show(r));
r = run("add-item", "--item", "M-01", "--bars", "S0,x");
expect("棒次格式不對為用法錯誤（2）", r.status === 2, show(r));
expect("還沒登記的項目，next 要求先 add-item", next().action === "add-items");
run("add-item", "--item", "M-01", "--bars", "S0,S1", "--slug", "feat-a", "--risk", "中");
run("add-item", "--item", "M-02", "--bars", "S1", "--slug", "feat-b", "--risk", "低");

// 2. 前置批次：有 S0 的項目先派 S0，S0 完成才能 prepare；前置批次只能派 S0
let n = next();
expect("前置批次 next 先派 M-01 S0", n.action === "dispatch" && n.item === "M-01" && n.bar === "S0", JSON.stringify(n));
r = run("dispatch", "--item", "M-02", "--bar", "S1");
expect("前置批次只能派 S0", r.status === 1 && /只能派 S0/.test(r.stderr), show(r));
r = run("prepare", "--item", "M-01");
expect("S0 沒完成不能 prepare", r.status === 1 && /S0/.test(r.stderr), show(r));
run("dispatch", "--item", "M-01", "--bar", "S0", "--session", "local_x");
n = next();
expect("S0 派出後 next 等回報", n.action === "wait-report" && n.bar === "S0", JSON.stringify(n));
expect("S0 派出時項目仍在前置批次", state().items["M-01"].status === "planned");

// 3. 派工與回報
r = run("report", "--item", "M-01", "--bar", "S0", "--status", "done", "--commit", "abc1234");
expect("done 沒附印記與審查就拒絕", r.status === 1 && /印記/.test(r.stderr), show(r));
r = run("report", "--item", "M-01", "--bar", "S0", "--status", "done", "--commit", "abc1234", "--stamp", ".scratch/feat-a/verify-S0.json", "--review", ".scratch/feat-a/review-S0.md");
expect("done 附齊 commit、印記、審查就收下", r.status === 0, show(r));
r = run("report", "--item", "M-01", "--bar", "S0", "--status", "done", "--commit", "abc1234", "--stamp", "x", "--review", "y");
expect("沒有派出的棒次不能重複回報", r.status === 1, show(r));
n = next();
expect("S0 完成後 next 要 prepare 兩個項目", n.action === "prepare" && n.items.length === 2, JSON.stringify(n));
run("prepare", "--item", "M-01"); run("prepare", "--item", "M-02");
r = run("dispatch", "--item", "M-01", "--bar", "S2");
expect("沒有的棒次拒絕", r.status === 1, show(r));

// 4. 失敗、風險只升不降
run("dispatch", "--item", "M-01", "--bar", "S1");
r = run("report", "--item", "M-01", "--bar", "S1", "--status", "failed");
expect("failed 沒附原因就拒絕", r.status === 1, show(r));
run("report", "--item", "M-01", "--bar", "S1", "--status", "failed", "--reason", "驗證連續失敗 3 輪");
n = next();
expect("失敗後 next 交使用者", n.action === "wait-human" && n.bar === "S1", JSON.stringify(n));
run("dispatch", "--item", "M-01", "--bar", "S1");
run("report", "--item", "M-01", "--bar", "S1", "--status", "done", "--commit", "def5678", "--stamp", "s", "--review", "v", "--risk", "高", "--todo", "SpotBugs 排除要使用者核可");
expect("回報可把風險往上升", state().items["M-01"].risk === "高");
r = run("set-item", "--item", "M-01", "--risk", "中");
expect("風險只升不降", r.status === 1 && /只升不降/.test(r.stderr), show(r));

// 5. 等人裁決
run("block", "--item", "M-02", "--reason", "擴大涵蓋", "--question", "要不要納入 X？", "--blocking");
r = run("dispatch", "--item", "M-02", "--bar", "S1");
expect("擋住的裁決期間不能派", r.status === 1, show(r));
n = next();
expect("M-01 全部完成時 next 要求進閘門", n.action === "gate" && n.item === "M-01", JSON.stringify(n));

// 6. 閘門與核准綁 SHA（M-01 已升為高風險）
r = run("gate", "--item", "M-02", "--sha", head());
expect("棒次沒完成不能進閘門", r.status === 1, show(r));
const sha1 = head();
run("gate", "--item", "M-01", "--sha", sha1);
n = next();
expect("高風險項目的閘門擋住後續", n.action === "wait-gate" && n.item === "M-01", JSON.stringify(n));
r = run("gate", "--item", "M-01", "--sha", sha1);
expect("同 SHA 重複進閘門不重複記錄", r.status === 0 && /已在閘門/.test(r.stdout) && state().log.filter((l) => l.event === "gate").length === 1, show(r));
r = run("approve", "--item", "M-01", "--sha", "0000000");
expect("核准的 SHA 不是進閘門時的就拒絕，訊息不推測原因", r.status === 1 && /不是進閘門時的/.test(r.stderr) && !/之後有新 commit/.test(r.stderr), show(r));
r = run("approve", "--item", "M-01", "--sha", sha1.slice(0, 8));
expect("核准進閘門時的 SHA（短 SHA 亦可），並印出結果", r.status === 0 && /核准/.test(r.stdout), show(r));
n = next();
expect("高風險項目核准後 next 是等 push，且標示停下", n.action === "wait-push" && n.stopped === true, JSON.stringify(n));
r = run("check-approval", "--item", "M-01", "--repo", GIT);
expect("HEAD 就是核准的 commit 時相符", r.status === 0 && /相符/.test(r.stdout), show(r));
git("commit", "-q", "--allow-empty", "-m", "after approval");
r = run("check-approval", "--item", "M-01", "--repo", GIT);
expect("核准後多了 commit 就不符（1）", r.status === 1 && /核准作廢/.test(r.stdout), show(r));
r = run("done", "--item", "M-02");
expect("沒核准不能標完成", r.status === 1, show(r));
r = run("done", "--item", "M-01");
expect("沒有記下 worktree 也沒給 --repo 時為用法錯誤（2）", r.status === 2 && /--repo/.test(r.stderr), show(r));
r = run("done", "--item", "M-01", "--repo", GIT);
expect("遠端還沒有分支時不標完成", r.status === 1 && /還沒 push/.test(r.stderr), show(r));
git("push", "-q", "origin", "HEAD:refs/heads/main");
r = run("done", "--item", "M-01", "--repo", GIT);
expect("遠端 SHA 不是核准的 SHA 時不標完成", r.status === 1 && /不一致/.test(r.stderr), show(r));
r = run("done", "--item", "M-01", "--repo", GIT, "--remote", "nowhere");
expect("連不上遠端時不標完成", r.status === 1 && /無法確認/.test(r.stderr), show(r));
git("push", "-q", "-f", "origin", `${sha1}:refs/heads/main`);
r = run("done", "--item", "M-01", "--repo", GIT);
expect("遠端 SHA 等於核准的 SHA 才標完成", r.status === 0 && /完成/.test(r.stdout) && state().items["M-01"].status === "done", show(r));

// 7. 中低風險閘門不擋；不擋的裁決不擋派工
run("unblock", "--item", "M-02", "--decision", "不納入");
n = next();
expect("解除裁決後派 M-02 S1", n.action === "dispatch" && n.item === "M-02", JSON.stringify(n));
run("block", "--item", "M-02", "--reason", "命名", "--question", "要不要改名？");
n = next();
expect("不擋的裁決照常派工", n.action === "dispatch" && n.item === "M-02", JSON.stringify(n));

// 7b. 換手、裁決、回報的正式欄位、分支與 worktree
r = run("handoff", "--to", "local_coord2", "--note", "M-01 完成後換手");
expect("handoff 記下現任協調者", r.status === 0 && /#2 local_coord2/.test(r.stdout), show(r));
r = run("decide", "--item", "M-02", "--question", "基底分支？", "--decision", "疊在 M-01 上");
expect("decide 記下沒有先 block 的裁決", r.status === 0 && state().items["M-02"].decisions.some((d) => d.decision === "疊在 M-01 上"), show(r));
r = run("unblock", "--item", "M-01", "--decision", "x");
expect("沒在等裁決時 unblock 拒絕並指向 decide", r.status === 1 && /decide/.test(r.stderr), show(r));
r = run("dispatch", "--item", "M-02", "--bar", "S1", "--session", "local_s1", "--branch", "feat/m-02");
expect("dispatch 印出結果並記下分支", r.status === 0 && /已派出/.test(r.stdout) && state().items["M-02"].branch === "feat/m-02", show(r));
r = run("report", "--item", "M-02", "--bar", "S1", "--status", "done", "--commit", "bbbbbbb", "--stamp", "s2", "--review", "v2",
  "--allow", "docs/plan.md", "--allow", "docs/tasks.md", "--listed", "AD1, AD3", "--findings", "F1,F3", "--worktree", GIT);
expect("report 收下放行路徑、列出級決策、發現與 worktree", r.status === 0 && state().items["M-02"].barState.S1.allow.length === 2
  && state().items["M-02"].barState.S1.listed === "AD1,AD3" && state().items["M-02"].worktree === path.resolve(GIT), show(r));
run("gate", "--item", "M-02", "--sha", head());
run("approve", "--item", "M-02", "--sha", head());
r = run("check-approval", "--item", "M-02");
expect("check-approval 預設用該項目記下的 worktree", r.status === 0 && /相符/.test(r.stdout), show(r));
run("unblock", "--item", "M-02", "--decision", "不改名");
n = next();
expect("只剩已核准的項目時 next 是等 push，且標示停下", n.action === "wait-push" && n.stopped === true && /M-02/.test(n.say), JSON.stringify(n));
r = run("done", "--item", "M-02", "--branch", "feat/m-02");
expect("done 預設用該項目的 worktree；遠端沒有分支就拒絕", r.status === 1 && /feat\/m-02/.test(r.stderr), show(r));
git("push", "-q", "origin", "HEAD:refs/heads/feat/m-02");
r = run("done", "--item", "M-02");
expect("done 用記下的 worktree 與分支確認遠端", r.status === 0, show(r));
n = next();
expect("全部完成時 next 是 finished 且標示停下", n.action === "finished" && n.stopped === true, JSON.stringify(n));

// 8. state.md：待同步 spec 的票、回報欄位、下一步
mkdirSync(path.join(SCRATCH, "feat-a", "issues"), { recursive: true });
writeFileSync(path.join(SCRATCH, "feat-a", "issues", "01-x.md"), "# 01 — x\n\nStatus: decided-by-advisor\n\n## spec 修訂文字\n改 D1\n");
writeFileSync(path.join(SCRATCH, "feat-a", "issues", "02-y.md"), "# 02 — y\n\nStatus: resolved\n\n## spec 修訂文字\n改 D2\n");
writeFileSync(path.join(SCRATCH, "feat-a", "issues", "03-z.md"), "# 03 — z\n\nStatus: open\n");
r = run("status");
const md = readFileSync(path.join(DIR, "state.md"), "utf8");
expect("state.md 列出待同步 spec 的票（只數有修訂文字且未 resolved 的）", /\| M-01 \| feat-a \| 高 \| done（核准 [0-9a-f]{8}） \| [^|]+ \| 1 \|/.test(md), md);
expect("state.md 列出回報的 commit、印記與待使用者的事", /M-01 S1：done，commit def5678，印記 `s`/.test(md) && /待使用者：SpotBugs/.test(md), md);
expect("state.md 列出放行路徑、列出級決策與發現", /放行 `docs\/plan.md` `docs\/tasks.md`/.test(md) && /列出級決策 AD1,AD3/.test(md) && /待裁決的發現 F1,F3/.test(md), md);
expect("state.md 列出現任協調者、分支與 worktree、全部裁決", /現任協調者：#2 local_coord2/.test(md) && /M-02：分支 feat\/m-02/.test(md)
  && /要不要納入 X？→ 不納入/.test(md) && /基底分支？→ 疊在 M-01 上/.test(md), md);
r = run("status", "--json");
expect("status --json 附 next", r.status === 0 && JSON.parse(r.stdout).next.action === "finished", show(r));

// 9. 手動模式：完成一棒後下一棒要問使用者（目錄依慣例放 .scratch/coord/<範圍>，待同步票仍從 .scratch 數）
const DIR2 = path.join(SCRATCH, "coord", "M-03");
mkdirSync(DIR2, { recursive: true });
writeFileSync(path.join(DIR2, "handoff.md"), "舊交接\n");
const run2 = (...args) => spawnSync("node", [SCRIPT, args[0], "--dir", DIR2, ...args.slice(1)], { encoding: "utf8" });
r = run2("init", "--range", "M-03");
expect("init 遇到目錄裡有其他檔案時提醒", r.status === 0 && /提醒/.test(r.stdout) && /handoff.md/.test(r.stdout), show(r));
run2("add-item", "--item", "M-03", "--bars", "S1,S2", "--slug", "feat-a");
run2("prepare", "--item", "M-03");
run2("dispatch", "--item", "M-03", "--bar", "S1");
run2("report", "--item", "M-03", "--bar", "S1", "--status", "done", "--commit", "aaaaaaa", "--stamp", "s", "--review", "v");
const n2 = JSON.parse(run2("next").stdout.trim().split("\n").pop());
expect("手動模式完成一棒後 next 是問使用者", n2.action === "ask-continue" && n2.bar === "S2", JSON.stringify(n2));
expect("狀態目錄在 .scratch/coord/<範圍> 時，仍從 .scratch 數待同步的票", /\| M-03 \| feat-a \| [^|]+ \| [^|]+ \| [^|]+ \| 1 \|/.test(readFileSync(path.join(DIR2, "state.md"), "utf8")));

// 9b. 完成依據為使用者核准（沒有 remote 的專案）：核准後直接 done，不查遠端；高風險不會永遠擋住後續
const DIR3 = path.join(SCRATCH, "coord", "M-04");
const GIT3 = path.join(SB, "repo-no-remote");
mkdirSync(GIT3, { recursive: true });
const git3 = (...a) => spawnSync("git", ["-C", GIT3, ...a], { encoding: "utf8" });
git3("init", "-q", "-b", "feat/m-04");
git3("config", "user.name", "coord-test"); git3("config", "user.email", "coord-test@example.invalid");
git3("config", "core.hooksPath", "/dev/null");
git3("commit", "-q", "--allow-empty", "-m", "base");
const sha3 = git3("rev-parse", "HEAD").stdout.trim();
const run3 = (...args) => spawnSync("node", [SCRIPT, args[0], "--dir", DIR3, ...args.slice(1)], { encoding: "utf8" });
const next3 = () => JSON.parse(run3("next").stdout.trim().split("\n").pop());
r = run3("init", "--range", "M-04,M-05", "--mode", "auto", "--done-by", "none");
expect("--done-by 值不對為用法錯誤（2）", r.status === 2, show(r));
run3("init", "--range", "M-04,M-05", "--mode", "auto", "--done-by", "approval");
expect("沒指定 --done-by 時預設比對遠端", state().doneBy === "remote");
for (const id of ["M-04", "M-05"]) { run3("add-item", "--item", id, "--bars", "S1", "--risk", "高"); run3("prepare", "--item", id); }
run3("dispatch", "--item", "M-04", "--bar", "S1", "--branch", "feat/m-04", "--worktree", GIT3);
run3("report", "--item", "M-04", "--bar", "S1", "--status", "done", "--commit", sha3, "--stamp", "s", "--review", "v");
run3("gate", "--item", "M-04", "--sha", sha3);
expect("核准前高風險閘門照樣擋住後續", next3().action === "wait-gate", JSON.stringify(next3()));
r = run3("done", "--item", "M-04");
expect("以核准為依據時，沒核准仍不能標完成", r.status === 1, show(r));
run3("approve", "--item", "M-04", "--sha", sha3);
expect("核准後 next 直接要求 done，不等 push", next3().action === "done" && next3().item === "M-04", JSON.stringify(next3()));
git3("commit", "-q", "--allow-empty", "-m", "after approval");
r = run3("done", "--item", "M-04");
expect("核准後本機分支又有新 commit 就不標完成", r.status === 1 && /不一致/.test(r.stderr), show(r));
git3("reset", "-q", "--hard", sha3);
r = run3("done", "--item", "M-04");
expect("沒有 remote 也能標完成，並寫明未比對遠端", r.status === 0 && /未比對遠端/.test(r.stdout), show(r));
expect("完成後派出下一個項目", next3().action === "dispatch" && next3().item === "M-05", JSON.stringify(next3()));
expect("state.md 寫出完成依據", /完成依據：使用者核准/.test(readFileSync(path.join(DIR3, "state.md"), "utf8")));

// 9c. 加跑第 2 輪審查：同一棒重派，第 1 輪回報保留；狀態檔沿用沒有 round 欄位的舊格式
const DIR4 = path.join(SCRATCH, "coord", "M-06");
const run4 = (...args) => spawnSync("node", [SCRIPT, args[0], "--dir", DIR4, ...args.slice(1)], { encoding: "utf8" });
const next4 = () => JSON.parse(run4("next").stdout.trim().split("\n").pop());
const s4 = () => JSON.parse(readFileSync(path.join(DIR4, "state.json"), "utf8")).items["M-06"];
const rep4 = (bar, commit, ...more) => run4("report", "--item", "M-06", "--bar", bar, "--status", "done", "--commit", commit, "--stamp", "s", "--review", "v", ...more);
const disp4 = (bar, ...more) => run4("dispatch", "--item", "M-06", "--bar", bar, ...more);
run4("init", "--range", "M-06", "--mode", "auto");
run4("add-item", "--item", "M-06", "--bars", "S0,S1,S2", "--risk", "高");
disp4("S0"); rep4("S0", "aaaaaa0");
r = disp4("S0", "--round", "2");
expect("前置批次的 S0 可加跑第 2 輪", r.status === 0 && s4().status === "planned" && next4().action === "wait-report", show(r));
r = run4("prepare", "--item", "M-06");
expect("S0 第 2 輪回報前不能 prepare", r.status === 1, show(r));
rep4("S0", "aaaaaa0"); run4("prepare", "--item", "M-06");
r = disp4("S1", "--round", "2");
expect("還沒完成的棒不能帶 --round", r.status === 1 && /已完成的棒/.test(r.stderr), show(r));
disp4("S1", "--session", "local_r1"); rep4("S1", "aaaaaa1", "--findings", "F1");
expect("只跑一輪的棒不寫輪次欄位（與舊狀態檔相同）", !("round" in s4().barState.S1) && !("rounds" in s4().barState.S1));
r = disp4("S1");
expect("done 的棒不帶 --round 仍拒絕，並提示用法", r.status === 1 && /--round 2/.test(r.stderr), show(r));
r = disp4("S1", "--round", "3");
expect("輪次不能跳號", r.status === 1 && /--round 2/.test(r.stderr), show(r));
for (const bad of ["1", "x"]) { r = disp4("S1", "--round", bad); expect(`--round ${bad} 為用法錯誤（2）`, r.status === 2, show(r)); }
r = disp4("S1", "--round", "2", "--session", "local_r2");
expect("done 的棒可派第 2 輪，第 1 輪回報保留", r.status === 0 && s4().barState.S1.round === 2 && s4().barState.S1.rounds.length === 1
  && s4().barState.S1.rounds[0].commit === "aaaaaa1" && s4().barState.S1.rounds[0].session === "local_r1", show(r));
expect("第 2 輪回報前 next 等回報", next4().action === "wait-report" && next4().bar === "S1" && /第 2 輪/.test(next4().say), JSON.stringify(next4()));
r = disp4("S2");
expect("第 2 輪回報前不能派下一棒", r.status === 1, show(r));
r = disp4("S0", "--round", "3");
expect("同項目有棒在跑時不能加跑審查", r.status === 1 && /還在跑/.test(r.stderr), show(r));
run4("report", "--item", "M-06", "--bar", "S1", "--status", "failed", "--reason", "審查中斷");
r = disp4("S1", "--round", "3");
expect("第 2 輪失敗後不能跳到第 3 輪", r.status === 1 && /沿用同一輪/.test(r.stderr), show(r));
r = disp4("S1");
expect("第 2 輪失敗後重派沿用第 2 輪，第 1 輪回報仍在", r.status === 0 && s4().barState.S1.round === 2 && s4().barState.S1.rounds.length === 1, show(r));
r = rep4("S1", "bbbbbb1");
expect("第 2 輪回報收下，兩輪的 commit 都在", r.status === 0 && s4().barState.S1.commit === "bbbbbb1" && s4().barState.S1.rounds[0].commit === "aaaaaa1", show(r));
expect("第 2 輪完成後 next 派下一棒", next4().action === "dispatch" && next4().bar === "S2", JSON.stringify(next4()));
disp4("S2"); rep4("S2", "aaaaaa2"); disp4("S2", "--round", "2");
r = run4("gate", "--item", "M-06", "--sha", "aaaaaa2");
expect("最後一棒第 2 輪回報前不能進閘門", r.status === 1 && /S2/.test(r.stderr), show(r));
rep4("S2", "bbbbbb2");
const md4 = readFileSync(path.join(DIR4, "state.md"), "utf8");
expect("state.md 標出輪次並列出每一輪的回報", /S1:done（第 2 輪）/.test(md4) && /M-06 S1 第 1 輪：done，commit aaaaaa1.*F1/.test(md4) && /M-06 S1 第 2 輪：done，commit bbbbbb1/.test(md4), md4);
r = run4("gate", "--item", "M-06", "--sha", "bbbbbb2");
expect("各棒第 2 輪都完成後可進閘門", r.status === 0, show(r));
r = disp4("S2", "--round", "3");
expect("進閘門後不能加跑審查", r.status === 1 && /閘門/.test(r.stderr), show(r));
run4("approve", "--item", "M-06", "--sha", "bbbbbb2");
r = disp4("S2", "--round", "3");
expect("核准後不能加跑審查", r.status === 1 && s4().status === "approved", show(r));
{
  const p = path.join(DIR4, "state.json"), j = JSON.parse(readFileSync(p, "utf8"));
  j.items["M-06"].status = "done"; writeFileSync(p, JSON.stringify(j));
}
r = disp4("S2", "--round", "3");
expect("項目完成後不能加跑審查", r.status === 1, show(r));

// 9d. 項目總審：依設定、實作棒數與升級後的風險，在閘門前派 FINAL
// 每個情境用自己的狀態目錄、互不相干，所以同時跑；情境內的步驟照順序
{
  const sh = (...a) => new Promise((ok) => execFile("node", [SCRIPT, ...a], { encoding: "utf8" }, (e, stdout, stderr) => ok({ status: e ? e.code : 0, stdout, stderr })));
  const sc = async (name, policy, bars, risk, mode = "auto") => {
    const dir = path.join(SCRATCH, "coord", name), file = path.join(dir, "state.json");
    const on = (cmd, ...a) => sh(cmd, "--dir", dir, "--item", "X", ...a);
    const rep = (bar, ...m) => on("report", "--bar", bar, "--status", "done", "--commit", "abc1234", "--stamp", "s", "--review", "v", ...m);
    await sh("init", "--dir", dir, "--range", "X", "--mode", mode, ...(policy ? ["--final-review", policy] : []));
    await on("add-item", "--bars", bars, "--risk", risk);
    if (!bars.startsWith("S0")) await on("prepare");
    return {
      on, rep, file, gate: () => on("gate", "--sha", "abc1234"), final: (...a) => on("dispatch", "--bar", "FINAL", ...a),
      each: async () => { for (const b of bars.split(",")) { await on("dispatch", "--bar", b); await rep(b); if (b === "S0") await on("prepare"); } },
      next: async () => JSON.parse((await sh("next", "--dir", dir)).stdout.trim().split("\n").pop()),
      it: () => JSON.parse(readFileSync(file, "utf8")).items.X, md: () => readFileSync(path.join(dir, "state.md"), "utf8"),
    };
  };
  const table = [
    ["f-none", "", "S1,S2", "高", "gate"], ["f-all", "all", "S1,S2", "低", "dispatch"], ["f-high-mid", "high", "S1,S2", "中", "gate"],
    ["f-single", "all", "S1", "高", "gate"], ["f-s0s1", "all", "S0,S1", "高", "gate"],
  ].map(([name, policy, bars, risk, want]) => async () => {
    const x = await sc(name, policy, bars, risk); await x.each();
    const nx = await x.next();
    expect(`總審 ${policy || "未設定"}、${bars}、風險${risk}：下一步是 ${want}`, nx.action === want && (want === "gate" || nx.bar === "FINAL"), JSON.stringify(nx));
    if (name !== "f-none") return;
    const d = await x.final();
    expect("沒設定時不能派 FINAL，state.md 也不提總審", d.status === 1 && !/總審/.test(x.md()), show(d));
    const j = JSON.parse(readFileSync(x.file, "utf8")); delete j.finalReview; writeFileSync(x.file, JSON.stringify(j));
    const g = await x.gate();
    expect("舊狀態檔沒有 finalReview 欄位時照舊進閘門", g.status === 0, show(g));
  });
  const upgraded = async () => {
    const x = await sc("f-up", "high", "S1,S2", "中");
    let r = await x.final();
    expect("中風險還沒升級時不做總審", r.status === 1, show(r));
    await x.on("dispatch", "--bar", "S1"); await x.rep("S1", "--risk", "高");
    r = await x.final();
    expect("棒次沒做完不能派總審", r.status === 1 && /S2/.test(r.stderr), show(r));
    await x.on("dispatch", "--bar", "S2"); await x.rep("S2");
    let nx = await x.next();
    expect("實作中升為高風險就要總審", nx.action === "dispatch" && nx.bar === "FINAL", JSON.stringify(nx));
    r = await x.gate();
    expect("總審沒做不能進閘門", r.status === 1 && /總審/.test(r.stderr), show(r));
    r = await x.final("--session", "local_f"); nx = await x.next();
    expect("派出總審後 next 等回報", r.status === 0 && nx.action === "wait-report" && nx.bar === "FINAL", show(r));
    r = await x.gate();
    expect("總審回報前不能進閘門", r.status === 1, show(r));
    r = await x.on("skip-final", "--decision", "不做");
    expect("總審派出後不能跳過", r.status === 1, show(r));
    await x.rep("FINAL");
    r = await x.on("dispatch", "--bar", "S1", "--round", "2");
    expect("總審派過後不能再加跑單棒審查", r.status === 1 && /FINAL/.test(r.stderr), show(r));
    r = await x.final("--round", "2");
    const g = await x.gate();
    expect("總審修正後可派複查，複查回報前不能進閘門", r.status === 0 && g.status === 1, show(r) + show(g));
    await x.rep("FINAL");
    r = await x.gate();
    expect("總審完成後可進閘門，state.md 列出設定與兩輪", r.status === 0 && /項目總審：高風險/.test(x.md()) && /X FINAL 第 2 輪：done/.test(x.md()), show(r));
  };
  const skipped = async () => {
    const y = await sc("f-skip", "all", "S1,S2", "中"); await y.each();
    await y.final(); await y.on("report", "--bar", "FINAL", "--status", "failed", "--reason", "審查中斷");
    let nx = await y.next();
    expect("總審失敗交使用者", nx.action === "wait-human" && nx.bar === "FINAL", JSON.stringify(nx));
    let r = await y.on("skip-final");
    expect("跳過總審要附裁決", r.status === 2, show(r));
    r = await y.on("skip-final", "--decision", "使用者同意不做"); nx = await y.next();
    expect("使用者同意後可跳過，留下裁決與失敗原因", r.status === 0 && /審查中斷/.test(y.it().decisions[0].question) && nx.action === "gate", show(r));
    r = await y.gate();
    expect("跳過後可進閘門", r.status === 0, show(r));
  };
  const late = async () => {
    const z = await sc("f-late", "high", "S1,S2", "中"); await z.each(); await z.gate(); await z.on("set-item", "--risk", "高");
    let r = await z.on("approve", "--sha", "abc1234"), nx = await z.next();
    expect("進閘門後才升為高風險，核准前要補總審", r.status === 1 && /總審/.test(r.stderr) && nx.bar === "FINAL", show(r));
    await z.final(); await z.rep("FINAL");
    nx = await z.next(); r = await z.on("approve", "--sha", "abc1234");
    expect("補做總審後要重新進閘門", nx.action === "gate" && r.status === 1, JSON.stringify(nx));
  };
  const manual = async () => {
    const m = await sc("f-manual", "all", "S1,S2", "低", "manual"); await m.each();
    const nx = await m.next();
    expect("手動模式派總審前先問使用者", nx.action === "ask-continue" && nx.bar === "FINAL", JSON.stringify(nx));
  };
  const badValue = async () => {
    const r = await sh("init", "--dir", path.join(SCRATCH, "coord", "f-bad"), "--range", "X", "--final-review", "maybe");
    expect("--final-review 值不對為用法錯誤（2）", r.status === 2, show(r));
  };
  await Promise.all([...table, upgraded, skipped, late, manual, badValue].map((f) => f()));
}

// 10. 用法錯誤
r = spawnSync("node", [SCRIPT, "bogus"], { encoding: "utf8" });
expect("不認得的子指令為用法錯誤（2）", r.status === 2, show(r));
r = run("report", "--item", "M-02", "--bar", "S1", "--status", "weird");
expect("--status 值不對為用法錯誤（2）", r.status === 2, show(r));

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
