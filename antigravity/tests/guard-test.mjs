// harness 層測試：對 antigravity/scripts/guard-*.mjs 餵 Antigravity PreToolUse JSON，驗證拒絕／放行。
// 執行：node antigravity/tests/guard-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AGY_ROOT = path.resolve(HERE, "..");
const SB = path.join(os.tmpdir(), `shan-agy-guard-sandbox-${process.pid}`);
const SBW = SB.replace(/\//g, "\\");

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
  const payload =
    typeof input === "string"
      ? input
      : JSON.stringify({
          cwd: SBW,
          workspacePaths: [SBW],
          ...input,
        });
  const r = spawnSync("node", [path.join(AGY_ROOT, "scripts", script)], {
    input: payload,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

  let parsed = null;
  let parseOk = true;
  try {
    parsed = JSON.parse((r.stdout || "").trim());
  } catch {
    parseOk = false;
  }

  let got = "invalid";
  let contractOk = false;
  if (parseOk && parsed && typeof parsed === "object") {
    if (parsed.decision === "deny") {
      got = "deny";
      contractOk =
        typeof parsed.reason === "string" && parsed.reason.includes("shan-guard：");
    } else if (parsed.decision === "allow") {
      got = "allow";
      contractOk = true;
    }
  }

  const ok = got === expect && contractOk && r.status === 0;
  if (!ok) fails++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${
      ok
        ? ""
        : `  expect=${expect} got=${got} contractOk=${contractOk} rc=${r.status} out=${r.stdout} err=${r.stderr}`
    }`
  );
}

const P = "guard-protected-paths.mjs";
const G = "guard-git.mjs";

const toolPath = (name, argKey, relOrAbs) => ({
  toolCall: {
    id: "t1",
    name,
    args: { [argKey]: relOrAbs },
  },
});
const W = (rel) => toolPath("write_file", "Path", path.join(SBW, rel));
const B = (CommandLine) => ({
  toolCall: {
    id: "t2",
    name: "run_command",
    args: { CommandLine },
  },
});

// 1. Antigravity 各種檔案編輯／寫入工具與欄位名稱
run("write_file (Path) spec requirements 拒絕（Windows 絕對路徑）", "deny", P, W("\\.kiro\\specs\\foo\\requirements.md"));
run("edit_file (Path) spec design 拒絕（相對路徑）", "deny", P, toolPath("edit_file", "Path", ".kiro/specs/foo/design.md"));
run("replace_file_content (TargetFile) spec design 拒絕", "deny", P, toolPath("replace_file_content", "TargetFile", path.join(SBW, ".kiro/specs/foo/design.md")));
run("multi_replace_file_content (TargetFile) steering 拒絕", "deny", P, toolPath("multi_replace_file_content", "TargetFile", ".kiro/steering/a/b.md"));
run("write_to_file (TargetFile) tasks.md 放行（allowed_paths）", "allow", P, toolPath("write_to_file", "TargetFile", path.join(SBW, ".kiro\\specs\\foo\\tasks.md")));
run("一般原始碼放行", "allow", P, W("\\src\\main\\java\\X.java"));

// 2. protected_existing_paths（含自我保護）
mkdirSync(path.join(SB, "src/main/resources/db/migration"), { recursive: true });
writeFileSync(path.join(SB, "src/main/resources/db/migration/V19__old.sql"), "-- applied");
run("已存在的 migration 拒絕（protected_existing_paths）", "deny", P, W("\\src\\main\\resources\\db\\migration\\V19__old.sql"));
run("新增的 migration 放行（檔案不存在）", "allow", P, W("\\src\\main\\resources\\db\\migration\\V20__x.sql"));
run("已存在的 migration 以相對路徑仍拒絕", "deny", P, toolPath("edit_file", "Path", "src/main/resources/db/migration/V19__old.sql"));
run("已存在的 .shan/guard.yaml 拒絕（自我保護）", "deny", P, W("\\.shan\\guard.yaml"));
writeFileSync(path.join(SB, ".shan", "config.md"), "<!-- shan-config: v2 -->");
run("已存在的 .shan/config.md 拒絕（自我保護）", "deny", P, W("\\.shan\\config.md"));
run(".shan 下未列入的其他檔放行", "allow", P, W("\\.shan\\other.md"));
run("大小寫不同仍拒絕", "deny", P, W("\\.Kiro\\Specs\\foo\\Design.md"));
run("無路徑參數放行（輸出 decision=allow）", "allow", P, { toolCall: { name: "edit_file", args: {} } });

// 3. run_command git 護欄
run("git commit --amend 拒絕", "deny", G, B("git commit --amend -m x"));
run("master 上 commit 拒絕", "deny", G, B('git add a && git commit -m "feat: x"'));
run("git -C 形式 master commit 拒絕", "deny", G, B(`git -C "${SBW}" commit -m x`));
run("git -C 無引號形式 master commit 拒絕", "deny", G, B(`git -C ${SB.replace(/\\/g, "/")} commit -m x`));
run("heredoc 多行 commit 在 master 拒絕", "deny", G, B("git commit -q -F - <<'EOF'\nfeat: x\n\nbody\nEOF"));
run("多行指令第二行 git commit 在 master 拒絕", "deny", G, B("git status\ngit commit -m x"));
run("--no-verify 拒絕", "deny", G, B("git commit --no-verify -m x"));
run("push -f 拒絕", "deny", G, B("git push -f origin feat"));
run("push --force 拒絕", "deny", G, B("git push --force origin feat"));
run("push --force-with-lease 拒絕", "deny", G, B("git push --force-with-lease"));
run("git log 放行", "allow", G, B("git log --oneline -5"));
run("非 git 指令含 --amend 字樣放行", "allow", G, B("rg -- --amend docs/"));
run("非 git 指令含 --no-verify 字樣放行", "allow", G, B("rg -- --no-verify docs/"));
run("grep -f 不當 force push", "allow", G, B("grep -f patterns file"));
run("git push 正常放行", "allow", G, B("git push -u origin feat/x"));
run("git 指令在 cwd 以外的 -C 目錄仍以專案根判斷分支", "deny", G, B("git -C /tmp commit -m x"));

// 4. feature 分支行為
git("checkout", "-q", "-b", "feat/x");
run("feature 分支 commit 放行", "allow", G, B("git commit -m x"));
run("feature 分支 amend 仍拒絕", "deny", G, B("git commit --amend"));

// 5. 停用與 fail-open
run("SHAN_GUARD_OFF=1 放行", "allow", P, W("\\.kiro\\specs\\foo\\design.md"), { SHAN_GUARD_OFF: "1" });
renameSync(guardPath, guardPath + ".bak");
run("無 guard.yaml 靜默放行", "allow", P, W("\\.kiro\\specs\\foo\\design.md"));
renameSync(guardPath + ".bak", guardPath);
run("壞 JSON 放行（fail-open）", "allow", G, "not json at all");
run("空輸入放行（fail-open）", "allow", P, "");

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
