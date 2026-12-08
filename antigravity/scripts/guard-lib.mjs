// shan-skills harness 層共用函式（Antigravity Node.js 版）。由 guard-*.mjs 匯入，不單獨執行。
//
// 約定：
//   - hook 的輸入是 stdin 的 JSON（camelCase：toolCall / workspacePaths / cwd）
//   - 任何自身錯誤一律 fail-open（輸出 {"decision":"allow"} 並 exit 0），護欄不得因為自己壞掉而擋住工作
//   - 放行輸出 {"decision":"allow"}（Antigravity PreToolUse 規定 decision 為必填，輸出 {} 會被判為無理由拒絕）；拒絕輸出 {"decision":"deny","reason":"..."}

import fs from "node:fs";
import path from "node:path";

/**
 * 讀取並解析 stdin JSON；解析失敗回傳 null（fail-open）。
 */
export function readHookInput() {
  try {
    const raw = fs.readFileSync(0, "utf8");
    if (!raw || !raw.trim()) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 取得專案根目錄並正規化為正斜線、無尾端斜線。
 */
export function getProjectRoot(payload) {
  const candidates = [
    Array.isArray(payload?.workspacePaths) ? payload.workspacePaths[0] : "",
    payload?.cwd,
    process.env.ANTIGRAVITY_PROJECT_DIR,
    process.env.CLAUDE_PROJECT_DIR,
  ];
  const raw = candidates.find((v) => typeof v === "string" && v.trim()) || "";
  return raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

/**
 * 取得 .shan/guard.yaml 路徑；停用或檔案不存在時回傳 null。
 */
export function getGuardFile(root) {
  if (process.env.SHAN_GUARD_OFF === "1") return null;
  if (!root) return null;
  const f = path.join(root, ".shan", "guard.yaml").replace(/\\/g, "/");
  return fs.existsSync(f) ? f : null;
}

/**
 * 去掉引號與行尾 # 註解（僅在引號外去除註解），並略過樣板佔位符 <...>。
 */
function cleanYamlScalar(raw) {
  const s = String(raw || "").trim();
  if (!s || s.startsWith("#")) return "";
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    const val = end > 0 ? s.slice(1, end) : s.slice(1);
    return val.startsWith("<") ? "" : val;
  }
  if (s.startsWith("'")) {
    const end = s.indexOf("'", 1);
    const val = end > 0 ? s.slice(1, end) : s.slice(1);
    return val.startsWith("<") ? "" : val;
  }
  const commentIdx = s.search(/\s+#/);
  const val = (commentIdx >= 0 ? s.slice(0, commentIdx) : s).trim();
  return val.startsWith("<") ? "" : val;
}

/**
 * 解析簡易版 .shan/guard.yaml（與 Bash 版 yaml_list / yaml_kv 規則相容）。
 */
export function parseGuardYaml(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  const listKeys = new Set([
    "protected_paths",
    "allowed_paths",
    "protected_existing_paths",
  ]);
  const scalarKeys = new Set([
    "default_branch",
    "deny_commit_on_default_branch",
    "deny_amend",
    "deny_no_verify",
    "deny_force_push",
  ]);

  const result = {
    protected_paths: [],
    allowed_paths: [],
    protected_existing_paths: [],
    default_branch: "",
    deny_commit_on_default_branch: "",
    deny_amend: "",
    deny_no_verify: "",
    deny_force_push: "",
  };

  let currentTopList = null;

  for (const rawLine of content.split(/\r?\n/)) {
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;

    // 頂層鍵（無縮排）
    const topMatch = rawLine.match(/^([A-Za-z_][A-Za-z0-9_]*):(?:\s*(.*))?$/);
    if (topMatch) {
      const key = topMatch[1];
      const rest = (topMatch[2] || "").trim();
      if (listKeys.has(key) && (!rest || rest.startsWith("#"))) {
        currentTopList = key;
        continue;
      }
      currentTopList = null;
      if (scalarKeys.has(key) && !result[key]) {
        const val = cleanYamlScalar(rest);
        if (val) result[key] = val;
      }
      continue;
    }

    // 頂層清單項目
    if (currentTopList) {
      const itemMatch = rawLine.match(/^\s+-\s+(.+)$/);
      if (itemMatch) {
        const val = cleanYamlScalar(itemMatch[1]);
        if (val) result[currentTopList].push(val);
        continue;
      }
    }

    // 任意縮排純量鍵（例如 git: 底下的欄位）
    const kvMatch = rawLine.match(/^\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.+)$/);
    if (kvMatch) {
      const key = kvMatch[1];
      if (scalarKeys.has(key) && !result[key]) {
        const val = cleanYamlScalar(kvMatch[2]);
        if (val) result[key] = val;
      }
    }
  }

  return result;
}

/**
 * 將簡易 glob（* 與 ** 皆跨越 /，大小寫不敏感）轉為 RegExp。
 */
function globToRegexSource(pattern) {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "*") {
      while (i + 1 < pattern.length && pattern[i + 1] === "*") i++;
      out += ".*";
    } else if (ch === "?") {
      out += ".";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      out += "\\" + ch;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * 比對路徑是否命中 glob 模式（相對於專案根、絕對路徑或尾段路徑）。
 */
export function matchesGlob(relPath, absPath, pattern) {
  const normPattern = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!normPattern) return false;
  const body = globToRegexSource(normPattern);
  const exactRe = new RegExp(`^${body}$`, "i");
  const suffixRe = new RegExp(`^.*/${body}$`, "i");
  return exactRe.test(relPath) || exactRe.test(absPath) || suffixRe.test(absPath);
}

/**
 * 放行並交回系統既有權限機制。
 */
export function allow() {
  process.stdout.write(JSON.stringify({ decision: "allow" }) + "\n");
  process.exit(0);
}

/**
 * 拒絕此次工具呼叫並回傳理由。
 */
export function deny(reason) {
  process.stdout.write(JSON.stringify({ decision: "deny", reason }) + "\n");
  process.exit(0);
}
