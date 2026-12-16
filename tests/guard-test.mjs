// harness 層測試：對 scripts/guard-*.sh 餵 PreToolUse JSON，驗證拒絕／放行。執行：node tests/guard-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
// 沙盒帶 PID：固定路徑時，併行跑兩份會互相 rmSync 與切分支，分支判斷那幾個案例會假性紅燈
const SB = path.join(os.tmpdir(), `shan-guard-sandbox-${process.pid}`);
const SBW = SB.replace(/\//g, "\\");

// 收尾清理註冊在 exit 上，不是直線語句：測試紅燈或中途 throw 時照樣清得掉。
// 帶 PID 之後 PID 不重複，開頭的 rmSync 已不再有「清掉上次殘留」的作用，
// 沒有這道就會每跑一次失敗的測試就在 temp 永久留一個沙盒。
process.on("exit", () => rmSync(SB, { recursive: true, force: true }));

rmSync(SB, { recursive: true, force: true });
mkdirSync(path.join(SB, ".shan"), { recursive: true });
const git = (...a) => spawnSync("git", ["-C", SB, ...a], { encoding: "utf8" });
git("init", "-q", "-b", "master");
git("commit", "-q", "--allow-empty", "-m", "init");
const GUARD = `version: 2
protected_paths:
  - ".kiro/specs/**/*.md"
  - ".kiro/steering/**"
allowed_paths:
  - ".kiro/specs/**/tasks.md"
protected_existing_paths:
  - "src/main/resources/db/migration/V*.sql"
  - ".shan/guard.yaml"
  - ".shan/config.md"
git:
  default_branch: "master"
  deny_commit_on_default_branch: true   # 註解
  deny_amend: true
  deny_no_verify: true
  deny_force_push: true
`;
const guardPath = path.join(SB, ".shan", "guard.yaml");
writeFileSync(guardPath, GUARD);

let fails = 0;
function run(name, expect, script, input, env = {}) {
  const r = spawnSync("bash", [`${REPO}/scripts/${script}`], {
    input: typeof input === "string" ? input : JSON.stringify({ cwd: SBW, ...input }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: SBW, ...env },
  });
  const got = r.stdout.includes('"deny"') ? "deny" : "allow";
  const ok = got === expect && r.status === 0;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  expect=${expect} got=${got} rc=${r.status} out=${r.stdout} err=${r.stderr}`}`);
}
const P = "guard-protected-paths.sh", G = "guard-git.sh";
const W = (rel) => ({ tool_name: "Write", tool_input: { file_path: path.join(SBW, rel), content: "x" } });
const B = (command) => ({ tool_name: "Bash", tool_input: { command } });
const PS = (command) => ({ tool_name: "PowerShell", tool_input: { command } });

run("spec requirements 拒絕（Windows 絕對路徑）", "deny", P, W("\\.kiro\\specs\\foo\\requirements.md"));
run("spec design 拒絕（相對路徑）", "deny", P, { tool_name: "Edit", tool_input: { file_path: ".kiro/specs/foo/design.md" } });
run("spec tasks.md 放行（allowed_paths）", "allow", P, W("\\.kiro\\specs\\foo\\tasks.md"));
run("一般原始碼放行", "allow", P, W("\\src\\main\\java\\X.java"));
mkdirSync(path.join(SB, "src/main/resources/db/migration"), { recursive: true });
writeFileSync(path.join(SB, "src/main/resources/db/migration/V19__old.sql"), "-- applied");
run("已存在的 migration 拒絕（protected_existing_paths）", "deny", P, W("\\src\\main\\resources\\db\\migration\\V19__old.sql"));
run("新增的 migration 放行（檔案不存在）", "allow", P, W("\\src\\main\\resources\\db\\migration\\V20__x.sql"));
run("已存在的 migration 以相對路徑仍拒絕", "deny", P, { tool_name: "Edit", tool_input: { file_path: "src/main/resources/db/migration/V19__old.sql" } });
run("已存在的 .shan/guard.yaml 拒絕（自我保護）", "deny", P, W("\\.shan\\guard.yaml"));
writeFileSync(path.join(SB, ".shan", "config.md"), "<!-- shan-config: v2 -->");
run("已存在的 .shan/config.md 拒絕", "deny", P, W("\\.shan\\config.md"));
run(".shan 下未列入的其他檔放行", "allow", P, W("\\.shan\\other.md"));
run("steering 子目錄拒絕", "deny", P, W("\\.kiro\\steering\\a\\b.md"));
run("content 內含假 file_path 不誤判", "allow", P, { tool_name: "Write", tool_input: { content: 'see "file_path":".kiro/specs/foo/design.md" here', file_path: path.join(SBW, "README.md") } });
run("大小寫不同仍拒絕", "deny", P, W("\\.Kiro\\Specs\\foo\\Design.md"));
run("NotebookEdit 的 notebook_path 也檢查", "deny", P, { tool_name: "NotebookEdit", tool_input: { notebook_path: path.join(SBW, ".kiro/specs/x/y.md") } });
run("git commit --amend 拒絕", "deny", G, B("git commit --amend -m x"));
run("master 上 commit 拒絕", "deny", G, B('git add a && git commit -m "feat: x"'));
run("git -C 形式 master commit 拒絕", "deny", G, B(`git -C "${SBW}" commit -m x`));
run("heredoc 多行 commit 在 master 拒絕", "deny", G, B("git commit -q -F - <<'EOF'\nfeat: x\n\nbody\nEOF"));
run("--no-verify 拒絕", "deny", G, B("git commit --no-verify -m x"));
run("push -f 拒絕", "deny", G, B("git push -f origin feat"));
run("push --force-with-lease 拒絕", "deny", G, B("git push --force-with-lease"));
run("git log 放行", "allow", G, B("git log --oneline -5"));
run("非 git 指令含 --amend 字樣放行", "allow", G, B("grep -rn -- --amend docs/"));
run("grep -f 不當 force push", "allow", G, B("grep -f patterns file"));
run("git push 正常放行", "allow", G, B("git push -u origin feat/x"));
run("git 指令在 cwd 以外的 -C 目錄仍以專案根判斷分支", "deny", G, B("git -C /tmp commit -m x"));
run("PowerShell：master 上 commit 拒絕", "deny", G, PS('git add a; git commit -m "feat: x"'));
run("PowerShell：& git push --force 拒絕", "deny", G, PS("& git push --force origin feat"));
run("PowerShell：git.exe commit --amend 拒絕", "deny", G, PS("git.exe commit --amend --no-edit"));
run("PowerShell：Get-ChildItem 放行", "allow", G, PS("Get-ChildItem -Force"));
git("checkout", "-q", "-b", "feat/x");
run("feature 分支 commit 放行", "allow", G, B("git commit -m x"));
run("feature 分支 amend 仍拒絕", "deny", G, B("git commit --amend"));
writeFileSync(guardPath, GUARD.replace("deny_force_push: true", "deny_force_push: true\n  deny_push: true"));
run("deny_push：git push 拒絕", "deny", G, B("git push -u origin feat/x"));
run("deny_push：PowerShell git push 拒絕", "deny", G, PS("git push origin feat/x"));
run("deny_push：串在 commit 後面的 push 拒絕", "deny", G, B("git commit -m x && git push"));
run("deny_push：git log 仍放行", "allow", G, B("git log --oneline -3"));
run("deny_push：grep push 字樣不誤判", "allow", G, B("grep -rn 'git push' docs/"));
// 驗收鎖定：acceptance_manifests 指向的清單寫「鎖定：是」時，鎖住清單與它列出的測試檔，只放行刪除停用標記行
writeFileSync(guardPath, GUARD.replace("allowed_paths:\n", 'allowed_paths:\n  - "src/test/**"\n')
  + 'acceptance_manifests:\n  - "docs/specs/*/acceptance.md"   # 驗收清單\n');
const ACC_DIR = path.join(SB, "docs/specs/feat-a");
const TEST_REL = "src/test/java/a/FooAcceptanceIT.java";
mkdirSync(ACC_DIR, { recursive: true });
mkdirSync(path.join(SB, "src/test/java/a"), { recursive: true });
const MARK = '    @org.junit.jupiter.api.Disabled("acceptance-pending feat-a A1")';
writeFileSync(path.join(SB, TEST_REL), `class FooAcceptanceIT {\n${MARK}\n    void a1() {}\n}\n`);
const manifest = (lock) => `# 驗收條件清單\n\n- **鎖定**：${lock}\n\n## 清單\n\n| 編號 | REQ |\n|---|---|\n| A1 | 1.1 |\n\n## 鎖定檔案\n\n- \`${TEST_REL}\`\n- \`src/test/java/a/BarAcceptanceIT.java\`（第二個檔）\n\n## 備註\n\n- \`src/test/java/a/NotLocked.java\`\n`;
const accPath = path.join(ACC_DIR, "acceptance.md");
const E = (old_string, new_string, rel = TEST_REL) => ({ tool_name: "Edit", tool_input: { file_path: path.join(SBW, rel), old_string, new_string } });
writeFileSync(accPath, manifest("否（驗收棒進行中）"));
run("驗收：清單未鎖定時改測試放行", "allow", P, W(TEST_REL));
run("驗收：清單未鎖定時改清單放行", "allow", P, E("否（驗收棒進行中）", "是", "docs/specs/feat-a/acceptance.md"));
writeFileSync(accPath, manifest("是").replace(/\n/g, "\r\n"));
run("驗收：鎖定時 Write 測試拒絕（CRLF 清單、allowed_paths 解不開）", "deny", P, W(TEST_REL));
run("驗收：鎖定時大小寫不同的 Windows 路徑仍拒絕", "deny", P, W("\\SRC\\test\\java\\a\\FooAcceptanceIT.java"));
run("驗收：鎖定時清單本身拒絕", "deny", P, E("是", "否", "docs/specs/feat-a/acceptance.md"));
run("驗收：清單第二個檔也鎖", "deny", P, W("src/test/java/a/BarAcceptanceIT.java"));
run("驗收：鎖定檔案節以外提到的檔不鎖", "allow", P, W("src/test/java/a/NotLocked.java"));
run("驗收：正式程式碼不受影響", "allow", P, W("src/main/java/a/Foo.java"));
run("驗收：只刪標記行（不含換行）放行", "allow", P, E(`{\n${MARK}\n    void a1() {}`, "{\n    void a1() {}"));
run("驗收：只刪標記行（連同換行）放行", "allow", P, E(`${MARK}\n`, ""));
run("驗收：連同前一行的換行一起刪放行", "allow", P, E(`{\n${MARK}`, "{"));
run("驗收：刪標記又改斷言拒絕", "deny", P, E(`${MARK}\n    void a1() {}`, "    void a1() { x(); }"));
run("驗收：改斷言拒絕", "deny", P, E("void a1() {}", "void a1() { x(); }"));
run("驗收：新增標記行拒絕", "deny", P, E("    void a1() {}", `${MARK}\n    void a1() {}`));
run("驗收：沒有變更拒絕", "deny", P, E("void a1() {}", "void a1() {}"));
run("驗收：MultiEdit 全是刪標記放行", "allow", P, { tool_name: "MultiEdit", tool_input: { file_path: path.join(SBW, TEST_REL), edits: [{ old_string: `${MARK}\n`, new_string: "" }] } });
run("驗收：MultiEdit 夾帶其他修改拒絕", "deny", P, { tool_name: "MultiEdit", tool_input: { file_path: path.join(SBW, TEST_REL), edits: [{ old_string: `${MARK}\n`, new_string: "" }, { old_string: "a1()", new_string: "b1()" }] } });
writeFileSync(accPath, manifest("否（票 03）"));
run("驗收：使用者解鎖後改測試放行", "allow", P, W(TEST_REL));
writeFileSync(guardPath, GUARD);
run("驗收：guard 沒設 acceptance_manifests 不鎖", "allow", P, W(TEST_REL));
run("SHAN_GUARD_OFF=1 放行", "allow", P, W("\\.kiro\\specs\\foo\\design.md"), { SHAN_GUARD_OFF: "1" });
renameSync(guardPath, guardPath + ".bak");
run("無 guard.yaml 靜默放行", "allow", P, W("\\.kiro\\specs\\foo\\design.md"));
renameSync(guardPath + ".bak", guardPath);
// worktree：session 在 git worktree 裡工作時 CLAUDE_PROJECT_DIR 可能仍指向主 checkout，
// 護欄要以被寫入的檔案（沒有就看 cwd）所在的 worktree 為根，否則讀到主 checkout 的 guard.yaml 與分支
const WT = `${SB}-wt`, WTW = WT.replace(/\//g, "\\");
process.on("exit", () => rmSync(WT, { recursive: true, force: true }));
git("checkout", "-q", "-b", "side");
git("worktree", "add", "-q", WT, "master");
mkdirSync(path.join(WT, ".shan"), { recursive: true });
writeFileSync(path.join(WT, ".shan", "guard.yaml"), GUARD
  + 'acceptance_manifests:\n  - "docs/specs/*/acceptance.md"\n');
mkdirSync(path.join(WT, "docs/specs/feat-a"), { recursive: true });
writeFileSync(path.join(WT, "docs/specs/feat-a/acceptance.md"), manifest("是"));
mkdirSync(path.join(WT, "src/test/java/a"), { recursive: true });
writeFileSync(path.join(WT, TEST_REL), "class FooAcceptanceIT { void a1() {} }\n");
const WTI = (input) => JSON.stringify({ cwd: WTW, ...input });
run("worktree：鎖定的驗收測試在 worktree 裡也拒絕", "deny", P, WTI({ tool_name: "Write", tool_input: { file_path: path.join(WTW, TEST_REL), content: "x" } }));
run("worktree：以相對路徑寫入也拒絕", "deny", P, WTI({ tool_name: "Write", tool_input: { file_path: TEST_REL, content: "x" } }));
run("worktree：主 checkout 沒鎖的同名檔放行", "allow", P, { tool_name: "Write", tool_input: { file_path: path.join(SBW, TEST_REL), content: "x" } });
run("worktree：cwd 在 master 的 worktree 時 commit 拒絕", "deny", G, WTI(B("git commit -m x")));
run("worktree：cwd 在主 checkout 的 side 分支時 commit 放行", "allow", G, B("git commit -m x"));
const OTHER = `${SB}-other`;
process.on("exit", () => rmSync(OTHER, { recursive: true, force: true }));
mkdirSync(path.join(OTHER, ".shan"), { recursive: true });
spawnSync("git", ["-C", OTHER, "init", "-q", "-b", "master"]);
writeFileSync(path.join(OTHER, ".shan", "guard.yaml"), 'version: 2\nprotected_paths:\n  - "locked/**"\n');
run("worktree：別的 repo 不換根（照舊用專案的 guard）", "allow", P, { tool_name: "Write", tool_input: { file_path: path.join(OTHER, "locked", "a.md"), content: "x" } });
git("worktree", "remove", "--force", WT);
git("checkout", "-q", "master");

// 輸入由 bash 內建解析；太長或含 \uXXXX 才退回 node，兩條路徑的判斷要一致
const LONG = "x".repeat(30000);
run("解析：指令含跳脫的引號、反斜線與換行仍拒絕", "deny", G, B('echo "a\\b\\"c"\n\techo C:\\new; git commit --amend'));
run("解析：引號內的 git 字樣不因還原跳脫而誤判", "allow", G, B('echo "x \\" git push --force"'));
run("解析：\\u 跳脫的指令仍拒絕", "deny", G, '{"tool_name":"Bash","tool_input":{"command":"\\u0067it commit --amend"}}');
run("解析：超長指令仍拒絕", "deny", G, B("echo " + LONG + " && git commit --amend"));
run("解析：超長內容排在 file_path 前面仍拒絕", "deny", P, { tool_name: "Write", tool_input: { content: LONG, file_path: path.join(SBW, ".kiro/specs/foo/design.md") } });
run("解析：路徑含反斜線加 u 仍拒絕", "deny", P, W("\\.kiro\\steering\\use\\new\\table.md"));
writeFileSync(guardPath, GUARD.replace(/\n/g, "\r\n"));
run("guard.yaml 為 CRLF 時受保護路徑仍拒絕", "deny", P, W("\\.kiro\\specs\\foo\\design.md"));
run("guard.yaml 為 CRLF 時 amend 仍拒絕", "deny", G, B("git commit --amend"));
writeFileSync(guardPath, GUARD);

run("壞 JSON 放行", "allow", G, "not json at all");
run("空輸入放行", "allow", P, "");

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
