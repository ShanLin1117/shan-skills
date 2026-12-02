#!/usr/bin/env node
// PreToolUse（run_command）：依 .shan/guard.yaml 的 git 節攔下四類「絕不該做」的 git 指令。
// 「未經同意不 commit」無法由 hook 判斷同意，不在此處理。

import { spawnSync } from "node:child_process";
import {
  allow,
  deny,
  getGuardFile,
  getProjectRoot,
  parseGuardYaml,
  readHookInput,
} from "./guard-lib.mjs";

function isGitSub(cmd, sub) {
  const re = new RegExp(
    `(?:^|[;&|\\r\\n])\\s*git\\s+(?:-C\\s+(?:"[^"]+"|'[^']+'|\\S+)\\s+)?${sub}(?:\\s|$)`
  );
  return re.test(cmd);
}

function hasGitCmd(cmd) {
  return /(?:^|[;&|\r\n])\s*git(?:\s|$)/.test(cmd);
}

try {
  const payload = readHookInput();
  if (!payload) allow();

  const root = getProjectRoot(payload);
  const guardPath = getGuardFile(root);
  if (!guardPath) allow();

  const args = payload?.toolCall?.args || {};
  const cmd = args.CommandLine ?? args.command;
  if (typeof cmd !== "string" || !cmd.includes("git")) allow();

  const guard = parseGuardYaml(guardPath);

  if (
    guard.deny_amend === "true" &&
    isGitSub(cmd, "commit") &&
    /(?:^|\s)--amend(?:\s|$)/.test(cmd)
  ) {
    deny(
      "shan-guard：禁止 git commit --amend（.shan/guard.yaml: deny_amend）。審查後的修正一律另開 follow-up commit，保留「原本寫錯、審查後改對」的歷史。"
    );
  }

  if (
    guard.deny_no_verify === "true" &&
    hasGitCmd(cmd) &&
    /(?:^|\s)--no-verify(?:\s|$)/.test(cmd)
  ) {
    deny(
      "shan-guard：禁止 --no-verify（.shan/guard.yaml: deny_no_verify）。hook 被擋就修訊息或內容，不繞過。"
    );
  }

  if (
    guard.deny_force_push === "true" &&
    isGitSub(cmd, "push") &&
    /(?:^|\s)(?:--force|--force-with-lease|-f)(?:\s|$)/.test(cmd)
  ) {
    deny(
      "shan-guard：禁止 force push（.shan/guard.yaml: deny_force_push）。不得改寫已 push 的歷史。"
    );
  }

  if (
    guard.deny_commit_on_default_branch === "true" &&
    guard.default_branch &&
    isGitSub(cmd, "commit")
  ) {
    const res = spawnSync(
      "git",
      ["-C", root, "rev-parse", "--abbrev-ref", "HEAD"],
      { encoding: "utf8" }
    );
    const branch = (res.stdout || "").trim();
    if (res.status === 0 && branch === guard.default_branch) {
      deny(
        `shan-guard：目前在預設分支 \`${guard.default_branch}\` 上，禁止 commit（.shan/guard.yaml: deny_commit_on_default_branch）。先依 config G 節開分支。`
      );
    }
  }

  allow();
} catch {
  allow();
}
