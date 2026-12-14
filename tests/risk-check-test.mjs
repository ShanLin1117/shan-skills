// 高風險升級偵測測試：在暫存目錄建沙盒 repo，對 scripts/risk-check.sh 驗證各種情境。執行：node tests/risk-check-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "risk-check.sh");
const SB = path.join(os.tmpdir(), `shan-risk-sandbox-${process.pid}`);
process.on("exit", () => rmSync(SB, { recursive: true, force: true }));

rmSync(SB, { recursive: true, force: true });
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
git("config", "user.name", "risk-test");
git("config", "user.email", "risk-test@example.invalid");
git("config", "core.hooksPath", "/dev/null");
git("config", "core.autocrlf", "false");

const GUARD = `version: 2
protected_paths:
  - "docs/specs/**/requirements.md"
risk_high_paths:
  - "<例：src/main/resources/db/migration/**>"   # 樣板佔位符要略過
  - "src/main/resources/db/migration/**"   # migration
  - "src/*/security/**"                    # 權限、認證
  - "docs/audit.md"
# 這行註解不是清單項目
git:
  default_branch: "main"
`;
write(".shan/guard.yaml", GUARD);
write("src/main/java/app/Foo.java", "class Foo {}\n");
write("src/main/resources/db/migration/V1__init.sql", "create table t (id int);\n");
write("README.md", "readme\n");
const base = commit("base");

const sh = (...args) => spawnSync("bash", [SCRIPT, ...args], { cwd: SB, encoding: "utf8" });

let fails = 0;
function expect(name, cond, detail = "") {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
}
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;
const lines = (r) => r.stdout.split("\n").filter(Boolean);

// 1. 沒碰到高風險路徑 → 0，無輸出
git("switch", "-q", "-c", "item1");
write("src/main/java/app/Foo.java", "class Foo { int x; }\n");
write("README.md", "readme 2\n");
commit("item1");
let r = sh(base);
expect("沒碰到 → 結束代碼 0", r.status === 0, show(r));
expect("沒碰到 → 沒有輸出", r.stdout === "", show(r));

// 2. 新增 migration → 1，輸出路徑、glob、類別
write("src/main/resources/db/migration/V2__add.sql", "alter table t add c int;\n");
commit("item1 migration");
r = sh(base);
expect("新增 migration → 結束代碼 1", r.status === 1, show(r));
expect(
  "輸出 路徑<TAB>glob<TAB>類別",
  lines(r).includes("src/main/resources/db/migration/V2__add.sql\tsrc/main/resources/db/migration/**\tmigration"),
  show(r),
);
expect("只列碰到的檔，不列 Foo.java", !r.stdout.includes("Foo.java"), show(r));

// 3. 樣板佔位符不當成規則
expect("佔位符 <例：...> 被略過", !r.stdout.includes("<例"), show(r));

// 4. * 跨越 /，且不分大小寫
git("switch", "-q", "-c", "item2", base);
write("src/main/java/app/Security/Policy.java", "class Policy {}\n");
commit("item2");
r = sh(base);
expect("* 跨 / 且不分大小寫 → 命中", r.status === 1 && r.stdout.includes("src/main/java/app/Security/Policy.java\tsrc/*/security/**\t權限、認證"), show(r));

// 5. 沒寫類別的規則 → 「未標類別」
write("docs/audit.md", "audit\n");
commit("item2 audit");
r = sh(base);
expect("沒寫類別 → 未標類別", lines(r).includes("docs/audit.md\tdocs/audit.md\t未標類別"), show(r));

// 6. 三點 diff：base 分支在分岔後的改動不算
git("switch", "-q", "main");
write("src/main/resources/db/migration/V3__main_only.sql", "select 1;\n");
commit("main 上的 migration");
git("switch", "-q", "-c", "item3", base);
write("README.md", "readme 3\n");
const item3 = commit("item3");
r = sh("main", item3);
expect("三點 diff：main 分岔後的 migration 不算 → 0", r.status === 0 && r.stdout === "", show(r));

// 7. 改名把檔案移出高風險目錄：舊路徑也算
git("switch", "-q", "-c", "item4", base);
mkdirSync(path.join(SB, "sql"), { recursive: true });
const mv = git("mv", "src/main/resources/db/migration/V1__init.sql", "sql/V1__init.sql");
expect("git mv 成功（測試前置）", mv.status === 0, mv.stderr);
commit("item4 rename");
r = sh(base);
expect("改名的舊路徑在高風險區 → 1", r.status === 1 && r.stdout.includes("src/main/resources/db/migration/V1__init.sql"), show(r));

// 8. 非 ASCII 檔名原樣輸出（不被 quotepath 轉成八進位）
git("switch", "-q", "-c", "item5", base);
write("src/main/java/security/權限.java", "class X {}\n");
commit("item5");
r = sh(base);
expect("中文檔名原樣輸出", r.status === 1 && r.stdout.includes("src/main/java/security/權限.java"), show(r));

// 9. 預設 head 是 HEAD；指定 head 時以指定的為準
r = sh(base, base);
expect("head 指定為 base → 沒有差異 → 0", r.status === 0, show(r));

// 9b. --staged：已 commit 加上已 stage 的改動都算；未 stage 的不算；merge-base 之後 main 的改動不算
git("switch", "-q", "-c", "item6", base);
write("README.md", "readme 6\n");
commit("item6 safe");
r = sh("--staged", "main");
expect("--staged：只有安全改動 → 0", r.status === 0 && r.stdout === "", show(r));
write("src/main/resources/db/migration/V9__unstaged.sql", "select 9;\n");
r = sh("--staged", "main");
expect("--staged：未 stage 的 migration 不算 → 0", r.status === 0, show(r));
git("add", "src/main/resources/db/migration/V9__unstaged.sql");
r = sh("--staged", "main");
expect(
  "--staged：已 stage 的 migration → 1",
  r.status === 1 && lines(r).includes("src/main/resources/db/migration/V9__unstaged.sql\tsrc/main/resources/db/migration/**\tmigration"),
  show(r),
);
expect("--staged：main 分岔後的 V3 不算", !r.stdout.includes("V3__main_only"), show(r));
git("reset", "-q", "--hard");
git("clean", "-qfd", "src");
write("src/main/java/app/Security/Later.java", "class Later {}\n");
commit("item6 security");
r = sh("--staged", "main");
expect("--staged：已 commit 的高風險改動也算 → 1", r.status === 1 && r.stdout.includes("Later.java"), show(r));
r = sh("--staged", "main", "HEAD");
expect("--staged 多給 head → 2", r.status === 2, show(r));

// 10. --guard 指定別的檔
const other = path.join(SB, "other-guard.yaml");
writeFileSync(other, 'risk_high_paths:\n  - "README.md"   # 文件\n');
git("switch", "-q", "item1");
r = sh("--guard", other, base);
expect("--guard 用指定的清單", r.status === 1 && lines(r).includes("README.md\tREADME.md\t文件"), show(r));

// 11. 只有佔位符或沒有清單 → 3
writeFileSync(other, 'risk_high_paths:\n  - "<例：db/**>"   # migration\nprotected_paths:\n  - "x"\n');
r = sh("--guard", other, base);
expect("只有佔位符 → 3", r.status === 3 && r.stderr.includes("risk_high_paths"), show(r));
writeFileSync(other, 'protected_paths:\n  - "x"\n');
r = sh("--guard", other, base);
expect("沒有 risk_high_paths → 3", r.status === 3, show(r));

// 12. 沒有 guard.yaml → 3
rmSync(path.join(SB, ".shan"), { recursive: true, force: true });
r = sh(base);
expect("沒有 guard.yaml → 3", r.status === 3 && r.stderr.includes("guard.yaml"), show(r));

// 13. 用法與 ref 錯誤 → 2
r = sh();
expect("沒給 base → 2", r.status === 2, show(r));
r = sh("no-such-ref");
expect("base 不存在 → 2", r.status === 2 && r.stderr.includes("no-such-ref"), show(r));

console.log(fails ? `\n${fails} 個失敗` : "\n全部通過");
process.exit(fails ? 1 : 0);
