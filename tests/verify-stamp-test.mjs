// 驗證印記測試：在暫存目錄建沙盒 repo，對 scripts/verify-stamp.sh 的 run／check 驗證各種情境。執行：node tests/verify-stamp-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, appendFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "verify-stamp.sh");
const SB = path.join(os.tmpdir(), `shan-stamp-sandbox-${process.pid}`);
process.on("exit", () => rmSync(SB, { recursive: true, force: true }));

rmSync(SB, { recursive: true, force: true });
mkdirSync(SB, { recursive: true });
const git = (...a) => spawnSync("git", ["-C", SB, ...a], { encoding: "utf8" });
git("init", "-q", "-b", "main");
git("config", "user.name", "stamp-test");
git("config", "user.email", "stamp-test@example.invalid");
git("config", "core.hooksPath", "/dev/null");
git("config", "core.autocrlf", "false");
writeFileSync(path.join(SB, ".gitignore"), "target/\n.scratch/\n");
writeFileSync(path.join(SB, "a.txt"), "a\n");
mkdirSync(path.join(SB, "docs"), { recursive: true });
writeFileSync(path.join(SB, "docs", "tasks.md"), "- [ ] 任務 1\n");
git("add", "-A");
git("commit", "-q", "-m", "base");

const stamp = (name) => path.join(SB, ".scratch", `${name}.json`);
const sh = (...args) => spawnSync("bash", [SCRIPT, ...args], { cwd: SB, encoding: "utf8" });

let fails = 0;
function expect(name, cond, detail = "") {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
}
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;

// 1. 正常通過：stage → run → commit → check 相符
appendFileSync(path.join(SB, "a.txt"), "change 1\n");
git("add", "a.txt");
let r = sh("run", stamp("s1"), "--", "bash", "-c", "echo build ok; exit 0");
expect("run 通過時結束代碼 0", r.status === 0, show(r));
expect("印記檔與 log 都寫出", existsSync(stamp("s1")) && existsSync(stamp("s1").replace(/\.json$/, ".log")));
expect("log 含指令輸出", readFileSync(stamp("s1").replace(/\.json$/, ".log"), "utf8").includes("build ok"));
git("commit", "-q", "-m", "change 1");
r = sh("check", stamp("s1"));
expect("commit 後 check 相符", r.status === 0 && r.stdout.includes("相符"), show(r));

// 2. 有未 stage 的追蹤檔修改時拒絕
appendFileSync(path.join(SB, "a.txt"), "unstaged\n");
r = sh("run", stamp("s2"), "--", "bash", "-c", "exit 0");
expect("有未 stage 修改時 run 拒絕（結束代碼 2）", r.status === 2 && !existsSync(stamp("s2")), show(r));
git("add", "a.txt");

// 3. 驗證期間改了追蹤中的檔案 → 印記作廢
r = sh("run", stamp("s3"), "--", "bash", "-c", "echo during >> a.txt");
expect("驗證期間改檔時 run 結束代碼 90", r.status === 90, show(r));
expect("作廢的印記 valid 為 false", readFileSync(stamp("s3"), "utf8").includes('"valid": false'));
r = sh("check", stamp("s3"));
expect("作廢的印記 check 不符", r.status === 1 && r.stdout.includes("作廢"), show(r));
git("checkout", "--", "a.txt");

// 4. 驗證失敗的結束代碼照實記錄，check 不符
r = sh("run", stamp("s4"), "--", "bash", "-c", "exit 3");
expect("驗證失敗時 run 傳回指令的結束代碼", r.status === 3, show(r));
git("commit", "-q", "-m", "change 2");
r = sh("check", stamp("s4"));
expect("驗證失敗的印記 check 不符", r.status === 1 && r.stdout.includes("結束代碼為 3"), show(r));

// 5. 驗證後又改了程式碼才 commit → 不符；改的只有放行路徑 → 相符
r = sh("run", stamp("s5"), "--", "bash", "-c", "exit 0");
expect("s5 run 通過", r.status === 0, show(r));
writeFileSync(path.join(SB, "docs", "tasks.md"), "- [x] 任務 1\n");
git("add", "docs/tasks.md");
git("commit", "-q", "-m", "check task");
r = sh("check", stamp("s5"));
expect("驗證後改了文件、沒有放行時不符", r.status === 1 && r.stdout.includes("docs/tasks.md"), show(r));
r = sh("check", stamp("s5"), "--allow", "docs/**");
expect("差異只在放行路徑時相符並提醒", r.status === 0 && r.stdout.includes("放行路徑"), show(r));
r = sh("check", stamp("s5"), "--allow", "*.md");
expect("單星號不跨目錄（*.md 放行不了 docs/tasks.md）", r.status === 1, show(r));
appendFileSync(path.join(SB, "a.txt"), "after verify\n");
git("add", "a.txt");
git("commit", "-q", "-m", "sneaky change");
r = sh("check", stamp("s5"), "--allow", "docs/**");
expect("驗證後改了程式碼，即使有放行也不符", r.status === 1 && r.stdout.includes("a.txt"), show(r));
r = sh("check", stamp("s5"), "--allow", "docs/**", "HEAD~1");
expect("指定 commit 比對（HEAD~1 相符）", r.status === 0, show(r));
r = sh("check", stamp("s5"), "--allow", "docs/**", "a.md", "b.md");
expect("--allow 後面跟多個路徑：結束代碼 2 並提示每個路徑各帶一次", r.status === 2 && r.stderr.includes("各帶一次 --allow"), show(r));
r = sh("check", stamp("s5"), "--allow", "docs/**", "docs/tasks.md");
expect("--allow 後多出的單一路徑被當 commit：解不開時提示各帶一次", r.status === 2 && r.stderr.includes("各帶一次 --allow"), show(r));

// 6. 未追蹤檔只提醒，不影響相符
writeFileSync(path.join(SB, "notes.md"), "使用者自己的筆記\n");
appendFileSync(path.join(SB, "a.txt"), "change 6\n");
git("add", "a.txt");
r = sh("run", stamp("s6"), "--", "bash", "-c", "exit 0");
expect("有未追蹤檔時 run 照常通過", r.status === 0, show(r));
git("commit", "-q", "-m", "change 6");
r = sh("check", stamp("s6"));
expect("check 相符並列出未追蹤檔", r.status === 0 && r.stdout.includes("notes.md"), show(r));

// 8. 重跑驗證時保留舊印記（檔名帶舊 tree 前 8 碼），舊的仍可比對
const s1Old = readFileSync(stamp("s1"), "utf8").match(/"tree": "([0-9a-f]{8})/)[1];
writeFileSync(stamp("s1").replace(/\.json$/, ".full.log"), "完整 log 第一次\n");
appendFileSync(path.join(SB, "a.txt"), "change 8\n");
git("add", "a.txt");
r = sh("run", stamp("s1"), "--", "bash", "-c", "exit 0");
const archived = path.join(SB, ".scratch", `s1.${s1Old}.json`);
expect("重跑時舊印記改名保留", r.status === 0 && existsSync(archived) && existsSync(archived.replace(/\.json$/, ".log")), show(r));
expect(
  "另存的完整 log 跟著改名，不會被下次複製覆蓋",
  existsSync(archived.replace(/\.json$/, ".full.log")) && !existsSync(stamp("s1").replace(/\.json$/, ".full.log")),
  show(r),
);
expect("新印記取代原檔名", !readFileSync(stamp("s1"), "utf8").includes(`"tree": "${s1Old}`));
git("commit", "-q", "-m", "change 8");
r = sh("check", stamp("s1"));
expect("新印記與新 commit 相符", r.status === 0, show(r));
const change1 = git("log", "--format=%H", "--grep=^change 1$").stdout.trim();
r = sh("check", archived, change1);
expect("保留的舊印記仍能比對當時的 commit", r.status === 0, show(r));

// 7. 用法錯誤與找不到印記
r = sh("run", stamp("s7"), "bash", "-c", "exit 0");
expect("run 少了 -- 時為用法錯誤（2）", r.status === 2, show(r));
r = sh("check", stamp("missing"));
expect("找不到印記時 check 不符並列出現有印記", r.status === 1 && r.stdout.includes("s1.json"), show(r));
r = sh();
expect("沒有子指令時為用法錯誤（2）", r.status === 2, show(r));

// 8. 在主 checkout 核對 worktree 裡的印記：預設以印記所在的 repo 解 HEAD，--repo 可覆寫
const WT = path.join(SB, "..", `shan-stamp-wt-${process.pid}`);
process.on("exit", () => rmSync(WT, { recursive: true, force: true }));
git("worktree", "add", "-q", "-b", "wt-branch", WT);
const wtStamp = path.join(WT, ".scratch", "wt.json");
appendFileSync(path.join(WT, "a.txt"), "worktree change\n");
spawnSync("git", ["-C", WT, "add", "a.txt"]);
r = spawnSync("bash", [SCRIPT, "run", wtStamp, "--", "bash", "-c", "exit 0"], { cwd: WT, encoding: "utf8" });
expect("worktree 內 run 通過", r.status === 0, show(r));
spawnSync("git", ["-C", WT, "commit", "-q", "-m", "worktree change"]);
r = sh("check", wtStamp);
expect("在主 checkout 執行 check 時，以印記所在的 worktree 比對", r.status === 0 && r.stdout.includes("相符") && r.stdout.includes("shan-stamp-wt-"), show(r));
r = sh("check", wtStamp, "--repo", SB);
expect("--repo 指向主 checkout 時比對主 checkout 的 HEAD（不符）", r.status === 1 && r.stdout.includes("不符"), show(r));

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
