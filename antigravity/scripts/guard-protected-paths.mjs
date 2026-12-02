#!/usr/bin/env node
// PreToolUse（檔案編輯／寫入工具）：拒絕寫入 .shan/guard.yaml 的 protected_paths。
// allowed_paths 優先——用來替受保護目錄下的少數可寫檔開洞（例如 tasks.md 的勾選）。

import fs from "node:fs";
import path from "node:path";
import {
  allow,
  deny,
  getGuardFile,
  getProjectRoot,
  matchesGlob,
  parseGuardYaml,
  readHookInput,
} from "./guard-lib.mjs";

try {
  const payload = readHookInput();
  if (!payload) allow();

  const root = getProjectRoot(payload);
  const guardPath = getGuardFile(root);
  if (!guardPath) allow();

  const args = payload?.toolCall?.args || {};
  const rawFile =
    args.Path ??
    args.TargetFile ??
    args.AbsolutePath ??
    args.file_path ??
    args.notebook_path;

  if (typeof rawFile !== "string" || !rawFile.trim()) allow();

  const file = rawFile.trim().replace(/\\/g, "/");
  let rel = file;
  if (root && file.toLowerCase().startsWith(root.toLowerCase() + "/")) {
    rel = file.slice(root.length + 1);
  }
  const isAbs = file.startsWith("/") || /^[A-Za-z]:\//.test(file);
  const abs = isAbs ? file : path.join(root, rel).replace(/\\/g, "/");

  const guard = parseGuardYaml(guardPath);

  for (const p of guard.allowed_paths) {
    if (matchesGlob(rel, file, p)) allow();
  }

  for (const p of guard.protected_paths) {
    if (matchesGlob(rel, file, p)) {
      deny(
        `shan-guard：\`${rel}\` 命中受保護路徑 \`${p}\`（.shan/guard.yaml）。這是 spec 層級或不可逆的檔案：停下來、在草稿區 issues/ 開票、告知使用者，不要改寫。若是使用者明確要求修改，請使用者暫時調整 guard.yaml 或以 SHAN_GUARD_OFF=1 啟動。`
      );
    }
  }

  for (const p of guard.protected_existing_paths) {
    if (matchesGlob(rel, file, p) && fs.existsSync(abs)) {
      deny(
        `shan-guard：\`${rel}\` 是已存在的受保護檔（\`${p}\`，.shan/guard.yaml 的 protected_existing_paths）。已套用的 migration、護欄設定或已核可的文件不得修改，一律新增前向版本。若是使用者明確要求，請使用者暫時調整 guard.yaml 或以 SHAN_GUARD_OFF=1 啟動。`
      );
    }
  }

  allow();
} catch {
  allow();
}
