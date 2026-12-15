// 審查包快篩測試：在暫存目錄建沙盒 repo，對 scripts/stack-scan.mjs 驗證各種情境。執行：node tests/stack-scan-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "stack-scan.mjs");
const PACK = path.join(REPO, "skills", "shan-code-review", "references", "stacks", "spring-boot.scan.tsv");
const SB = path.join(os.tmpdir(), `shan-stackscan-sandbox-${process.pid}`);
const RULES = path.join(os.tmpdir(), `shan-stackscan-rules-${process.pid}`);
process.on("exit", () => {
  rmSync(SB, { recursive: true, force: true });
  rmSync(RULES, { recursive: true, force: true });
});

rmSync(SB, { recursive: true, force: true });
rmSync(RULES, { recursive: true, force: true });
mkdirSync(SB, { recursive: true });
mkdirSync(RULES, { recursive: true });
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
const rulesFile = (name, body) => {
  const p = path.join(RULES, name);
  writeFileSync(p, body);
  return p;
};

git("init", "-q", "-b", "main");
git("config", "user.name", "scan-test");
git("config", "user.email", "scan-test@example.invalid");
git("config", "core.hooksPath", "/dev/null");
git("config", "core.autocrlf", "false");

const R = rulesFile(
  "basic.tsv",
  [
    "# 註解行略過",
    "代號\t檔案 glob\t適用\tregex\t說明",
    "",
    "T-1\t**/*.java\t-\t\\bsynchronized\\b\tsync",
    "T-2\tsrc/test/**/*.java\t-\tThread\\.sleep\\(\tsleep",
    "T-3\t**/*.java\tboot>=3.4 boot<4\t@MockBean\\b\tmockbean",
    "T-4\t**/*.sql\t-\t(?i)\\bnot\\s+null\\b\tnotnull",
    "T-5\t**/*.java\t-\t^\\+\\+ \tplusplus",
  ].join("\n") + "\n",
);

write("src/main/java/app/Foo.java", "class Foo {\n  synchronized void legacy() {}\n  int a;\n}\n");
write("src/main/java/app/Gone.java", "class Gone { synchronized void x() {} }\n");
write("src/main/java/app/Old.java", "class Old {\n}\n");
write("README.md", "readme\n");
const base = commit("base");

const run = (...args) => spawnSync("node", [SCRIPT, ...args], { cwd: SB, encoding: "utf8" });

let fails = 0;
function expect(name, cond, detail = "") {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
}
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;
const hitLines = (r) => r.stdout.split("\n").filter((l) => l && !l.startsWith("#"));

// 1. 沒命中 → 0，只有摘要行
git("switch", "-q", "-c", "item");
write("README.md", "readme 2\n");
commit("item readme");
let r = run("--rules", R, base);
expect("沒命中 → 結束代碼 0", r.status === 0, show(r));
expect("沒命中 → 只有摘要行", hitLines(r).length === 0 && /# 快篩：規則 \d+\/\d+ 條適用，命中 0 處/.test(r.stdout), show(r));

// 2. 新增行命中 → 1，格式與行號正確；既有的 synchronized（未改動的行）不報
write(
  "src/main/java/app/Foo.java",
  "class Foo {\n  synchronized void legacy() {}\n  int a;\n  int b;\n  synchronized void added() {}\n}\n",
);
commit("item sync");
r = run("--rules", R, base);
expect("新增行命中 → 結束代碼 1", r.status === 1, show(r));
const h = hitLines(r);
expect(
  "輸出 路徑:行號<TAB>代號<TAB>說明<TAB>內容，行號是新檔的行號",
  h.includes("src/main/java/app/Foo.java:5\tT-1\tsync\tsynchronized void added() {}"),
  show(r),
);
expect("未改動的既有行不報", !h.some((l) => l.includes(":2\t")), show(r));
expect("摘要行寫出命中數", r.stdout.includes("命中 1 處"), show(r));

// 3. 檔案 glob：只限 src/test 的規則不比對 src/main
write("src/main/java/app/Waiter.java", "class Waiter { void w() throws Exception { Thread.sleep(10); } }\n");
write("src/test/java/app/WaiterTest.java", "class WaiterTest { void t() throws Exception { Thread.sleep(10); } }\n");
commit("item sleep");
r = run("--rules", R, base);
const h3 = hitLines(r);
expect("src/test 的 sleep 命中", h3.some((l) => l.startsWith("src/test/java/app/WaiterTest.java:1\tT-2\t")), show(r));
expect("src/main 的 sleep 不命中 T-2", !h3.some((l) => l.startsWith("src/main/java/app/Waiter.java") && l.includes("\tT-2\t")), show(r));

// 4. 版本條件
write("src/test/java/app/MockTest.java", "class MockTest {\n  @MockBean Foo foo;\n}\n");
commit("item mockbean");
r = run("--rules", R, "--versions", "boot=4.0 java=25", base);
expect("boot=4.0 → boot<4 的規則不適用", !r.stdout.includes("\tT-3"), show(r));
expect("摘要行的適用數扣掉不適用的", r.stdout.includes("規則 4/5 條適用"), show(r));
r = run("--rules", R, "--versions", "boot=3.5,java=21", base);
expect("boot=3.5（逗號分隔）→ 適用且不帶問號", hitLines(r).some((l) => l.includes("\tT-3\t")), show(r));
r = run("--rules", R, base);
expect("沒給版本 → 照樣套用，代號加問號", hitLines(r).some((l) => l.includes("\tT-3?\t")), show(r));
r = run("--rules", R, "--versions", "boot=3.3.9", base);
expect("boot=3.3.9 < 3.4 → 不適用", !r.stdout.includes("\tT-3"), show(r));

// 5. (?i) 不分大小寫
write("db/migration/V2__add.sql", "alter table t add c int Not Null default 0;\n");
commit("item migration");
r = run("--rules", R, base);
expect("(?i) 規則不分大小寫命中", hitLines(r).some((l) => l.startsWith("db/migration/V2__add.sql:1\tT-4\t")), show(r));

// 6. 刪除的檔案不掃；改名後新增的行照掃
git("rm", "-q", "src/main/java/app/Gone.java");
git("mv", "src/main/java/app/Old.java", "src/main/java/app/Renamed.java");
write("src/main/java/app/Renamed.java", "class Old {\n  synchronized void r() {}\n}\n");
commit("item rm and rename");
r = run("--rules", R, base);
const h6 = hitLines(r);
expect("刪除的檔案不出現", !h6.some((l) => l.includes("Gone.java")), show(r));
expect("改名後的新路徑照掃", h6.some((l) => l.startsWith("src/main/java/app/Renamed.java:2\tT-1\t")), show(r));

// 7. 內容以 "++ " 開頭的新增行，不會被當成檔頭
write("src/main/java/app/Plus.java", "class Plus {\n++ weird\n}\n");
commit("item plus");
r = run("--rules", R, base);
expect("內容 ++ 開頭的行照常比對", hitLines(r).some((l) => l.startsWith("src/main/java/app/Plus.java:2\tT-5\t")), show(r));

// 8. 三點比對：base 分支在分出之後的改動不算本項目
git("switch", "-q", "main");
write("src/main/java/app/MainOnly.java", "class MainOnly { synchronized void m() {} }\n");
const mainHead = commit("main moves on");
git("switch", "-q", "item");
r = run("--rules", R, mainHead);
expect("base 分支後續的改動不報", !r.stdout.includes("MainOnly.java"), show(r));
expect("本項目的改動照報", r.stdout.includes("Foo.java:5"), show(r));

// 9. --repo 從別的目錄指定 repo
r = spawnSync("node", [SCRIPT, "--rules", R, "--repo", SB, base], { cwd: os.tmpdir(), encoding: "utf8" });
expect("--repo 指定 repo", r.status === 1 && r.stdout.includes("Foo.java:5"), show(r));

// 10. 錯誤 → 2
r = run(base);
expect("缺 --rules → 2", r.status === 2, show(r));
r = run("--rules", R, "no-such-ref");
expect("解不開的 ref → 2", r.status === 2 && r.stderr.includes("no-such-ref"), show(r));
r = run("--rules", path.join(RULES, "missing.tsv"), base);
expect("規則檔不存在 → 2", r.status === 2, show(r));
r = run("--rules", rulesFile("cols.tsv", "X-1\t**/*.java\t-\tfoo\n"), base);
expect("欄位數不對 → 2，指出行號", r.status === 2 && r.stderr.includes("第 1 行"), show(r));
r = run("--rules", rulesFile("regex.tsv", "X-1\t**/*.java\t-\t(unclosed\tbad\n"), base);
expect("regex 不合法 → 2，指出代號", r.status === 2 && r.stderr.includes("X-1"), show(r));
r = run("--rules", rulesFile("cond.tsv", "X-1\t**/*.java\tboot~4\tfoo\tbad\n"), base);
expect("適用條件格式不對 → 2", r.status === 2 && r.stderr.includes("boot~4"), show(r));
r = run("--rules", R, "--versions", "boot=four", base);
expect("--versions 版本不是數字 → 2", r.status === 2, show(r));
r = run("--rules", R, "--bogus", base);
expect("不認得的選項 → 2", r.status === 2, show(r));

// 11. 隨附的 Spring Boot 規則檔能載入，並抓到典型寫法；import 行不當成外部呼叫
write(
  "src/main/java/app/Svc.java",
  [
    "import org.springframework.web.client.RestClient;",
    "class Svc {",
    '  void a(String token) { log.info("token={}", token); }',
    '  void b(String id) { em.createQuery("select o from Order o where o.id = " + id); }',
    "  void c() { try { x(); } catch (Exception e) { } }",
    "  @UpdateTimestamp(source = SourceType.DB) java.time.Instant updatedAt;",
    "}",
  ].join("\n") + "\n",
);
write("src/main/resources/application.yml", "spring:\n  jpa:\n    hibernate:\n      ddl-auto: update\n");
commit("item svc");
r = run("--rules", PACK, "--versions", "boot=4.0 java=25 postgres=18", base);
const h11 = hitLines(r);
expect("隨附規則檔載入成功", r.status === 1, show(r));
expect("SB-LOG-1：log 帶 token", h11.some((l) => l.includes("Svc.java:3\tSB-LOG-1\t")), show(r));
expect("SB-SEC-1：字串拼接查詢", h11.some((l) => l.includes("Svc.java:4\tSB-SEC-1\t")), show(r));
expect("SB-ERR-1：catch Exception", h11.some((l) => l.includes("Svc.java:5\tSB-ERR-1\t")), show(r));
expect("SB-CFG-1：ddl-auto update", h11.some((l) => l.includes("application.yml:4\tSB-CFG-1\t")), show(r));
expect("import 行不命中 SB-TX-2", !h11.some((l) => l.includes("Svc.java:1\t")), show(r));
expect("SB-JPA-5：資料庫產生的時間戳記", h11.some((l) => l.includes("Svc.java:6\tSB-JPA-5\t")), show(r));
expect("Boot 4 不套 SB-TEST-1", !h11.some((l) => l.includes("SB-TEST-1")), show(r));

console.log(fails ? `\n${fails} 個失敗` : "\n全部通過");
process.exit(fails ? 1 : 0);
