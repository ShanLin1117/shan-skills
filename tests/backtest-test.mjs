// 時光機回測腳本測試：在暫存目錄建沙盒 repo 與題目檔，對 evals/review-golden/backtest.sh 驗證各種情境。執行：node tests/backtest-test.mjs
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "evals", "review-golden", "backtest.sh");
const ROOT = path.join(os.tmpdir(), `shan-backtest-sandbox-${process.pid}`);
const SB = path.join(ROOT, "proj");
process.on("exit", () => rmSync(ROOT, { recursive: true, force: true }));

rmSync(ROOT, { recursive: true, force: true });
mkdirSync(SB, { recursive: true });
const git = (...a) => spawnSync("git", ["-C", SB, ...a], { encoding: "utf8" });
const write = (rel, content) => {
  mkdirSync(path.dirname(path.join(SB, rel)), { recursive: true });
  writeFileSync(path.join(SB, rel), content);
};
const commit = (msg) => {
  git("add", "-A");
  git("commit", "-q", "-m", msg);
  return git("rev-parse", "HEAD").stdout.trim();
};

git("init", "-q", "-b", "main");
git("config", "user.name", "backtest-test");
git("config", "user.email", "backtest-test@example.invalid");
git("config", "core.hooksPath", "/dev/null");
git("config", "core.autocrlf", "false");

write("src/Svc.java", "class Svc {\n  int a;\n  int b;\n  int c;\n}\n");
const base = commit("base");
write("src/Svc.java", "class Svc {\n  int a;\n  int b = buggy();\n  int c;\n}\n");
write("src/Other.java", "class Other {}\n");
const head = commit("item with bug");
write("src/Svc.java", "class Svc {\n  int a;\n  int b = fixed();\n  int c;\n  int d;\n}\n");
const fix = commit("fix bug");

const LIST = path.join(SB, "backtest.tsv");
writeFileSync(
  LIST,
  [
    "# 回測題目",
    "題號\t定點\t修正前 HEAD\t修正 commit\t類別\t說明",
    `B1\t${base}\t${head}\t${fix}\t交易\t秘密答案：buggy 會在交易外執行`,
    `B2\t${head}\t${base}\t${fix}\t反向\t定點不是祖先`,
    `B3\t${base}\t${head}`,
    `B4\t${base}\tdeadbeef\t${fix}\t壞\tcommit 不存在`,
  ].join("\n") + "\n",
);
git("add", "backtest.tsv");
commit("add list");

const run = (...args) => spawnSync("bash", [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8" });

let fails = 0;
function expect(name, cond, detail = "") {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
}
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;

// 1. 預設不提示：建 worktree 在修正前 HEAD，不洩漏答案
let out = path.join(ROOT, "wt-none");
let r = run(LIST, "B1", out);
expect("成功 → 0", r.status === 0, show(r));
expect("worktree 在修正前 HEAD", existsSync(out) && readFileSync(path.join(out, "src", "Svc.java"), "utf8").includes("buggy()"), show(r));
expect("印出 base、head、category", r.stdout.includes(`base=${base}`) && r.stdout.includes(`head=${head}`) && r.stdout.includes("category=交易"), show(r));
expect("預設不提示", r.stdout.includes("hint=（不提示）"), show(r));
expect("不印說明與修正 commit", !r.stdout.includes("秘密答案") && !r.stdout.includes(fix), show(r));
expect("最後一行是清理指令", r.stdout.trim().split("\n").pop().startsWith("清理：git -C"), show(r));
spawnSync("git", ["-C", SB, "worktree", "remove", "--force", out]);

// 2. --hint file：只列修正動到的檔案
out = path.join(ROOT, "wt-file");
r = run("--hint", "file", LIST, "B1", out);
expect("--hint file 列出修正的檔案", r.status === 0 && r.stdout.includes("  src/Svc.java"), show(r));
expect("--hint file 不列沒被修正的檔案", !r.stdout.includes("Other.java"), show(r));
spawnSync("git", ["-C", SB, "worktree", "remove", "--force", out]);

// 3. --hint line：修正前的行號範圍，含純插入
out = path.join(ROOT, "wt-line");
r = run("--hint", "line", LIST, "B1", out);
expect("--hint line 列出改動的行", r.status === 0 && r.stdout.includes("  src/Svc.java:3"), show(r));
expect("--hint line 標出純插入的位置", r.stdout.includes("  src/Svc.java:4（之後插入）"), show(r));
spawnSync("git", ["-C", SB, "worktree", "remove", "--force", out]);

// 4. --repo 明確指定（題目檔放在 repo 外）
const outside = path.join(ROOT, "list-outside.tsv");
writeFileSync(outside, readFileSync(LIST, "utf8"));
out = path.join(ROOT, "wt-repo");
r = run(outside, "B1", out);
expect("題目檔不在 repo 內又沒給 --repo → 2", r.status === 2 && r.stderr.includes("--repo"), show(r));
r = run("--repo", SB, outside, "B1", out);
expect("--repo 指定 repo", r.status === 0 && existsSync(out), show(r));
spawnSync("git", ["-C", SB, "worktree", "remove", "--force", out]);

// 5. 錯誤 → 2，且不建 worktree
const bad = (name, args, needle) => {
  const o = path.join(ROOT, `wt-bad-${name}`);
  const res = run(...args.map((a) => (a === "OUT" ? o : a)));
  expect(`${name} → 2`, res.status === 2 && (!needle || res.stderr.includes(needle)) && !existsSync(o), show(res));
};
bad("題號不存在", [LIST, "B9", "OUT"], "B9");
bad("定點不是祖先", [LIST, "B2", "OUT"], "祖先");
bad("欄位不足", [LIST, "B3", "OUT"], "欄位不足");
bad("commit 不存在", [LIST, "B4", "OUT"], "deadbeef");
bad("提示值不對", ["--hint", "all", LIST, "B1", "OUT"], "--hint");
bad("題目檔不存在", [path.join(ROOT, "nope.tsv"), "B1", "OUT"], "找不到題目檔");
bad("參數不足", [LIST, "B1"], null);
mkdirSync(path.join(ROOT, "exists"), { recursive: true });
r = run(LIST, "B1", path.join(ROOT, "exists"));
expect("輸出目錄已存在 → 2", r.status === 2 && r.stderr.includes("已存在"), show(r));

console.log(fails ? `\n${fails} 個失敗` : "\n全部通過");
process.exit(fails ? 1 : 0);
