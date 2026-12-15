#!/usr/bin/env node
// stack-scan.mjs — 審查包的 grep 快篩：只對 diff 新增的行比對審查包的快篩規則，命中交給第三軸當候選。
//
// 用法：
//   node stack-scan.mjs --rules <規則檔.scan.tsv> [--versions "boot=4.0 java=25"] [--repo <path>] <base> [head，預設 HEAD]
//
// 規則檔是 TSV，一行一條：代號<TAB>檔案 glob<TAB>適用<TAB>regex<TAB>說明。
//   - 空行、# 開頭的行與第一欄為「代號」的表頭略過
//   - 檔案 glob：** 跨越 /，* 與 ? 不跨越；不分大小寫
//   - 適用：「-」或空白為一律適用；否則是空白分隔的條件，例如 boot>=3.4 java<21，全部成立才適用。
//     --versions 沒給到的鍵，規則照樣套用（寧多勿漏），輸出時在代號後加「?」
//   - regex：JavaScript 正規表示式，以 (?i) 開頭表示不分大小寫
//
// 比對 git diff -U0 <base>...<head>（三點：從 merge-base 算起，只看本項目的改動）新增的行，
// 刪除的檔案與刪除的行不比對。
//
// 輸出：每處命中一行「<路徑>:<行號><TAB><代號><TAB><說明><TAB><該行內容（去頭尾空白，最多 160 字）>」，
//       最後一行「# 快篩：規則 <適用>/<全部> 條適用，命中 <N> 處」。
// 結束代碼：0 沒命中；1 有命中；2 用法、規則檔或 git 錯誤。

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

function die(msg) {
  process.stderr.write(`stack-scan：${msg}\n`);
  process.exit(2);
}
const USAGE =
  'node stack-scan.mjs --rules <規則檔.scan.tsv> [--versions "boot=4.0 java=25"] [--repo <path>] <base> [head]';

// ---- 參數 ----
const args = process.argv.slice(2);
let rulesPath = null;
let versionsArg = "";
let repo = ".";
const pos = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--rules" || a === "--versions" || a === "--repo") {
    if (i + 1 >= args.length) die(`${a} 缺值。用法：${USAGE}`);
    const v = args[++i];
    if (a === "--rules") rulesPath = v;
    else if (a === "--versions") versionsArg = v;
    else repo = v;
  } else if (a.startsWith("--")) {
    die(`不認得的選項 ${a}。用法：${USAGE}`);
  } else pos.push(a);
}
if (!rulesPath || pos.length < 1 || pos.length > 2) die(`用法：${USAGE}`);
const [base, head = "HEAD"] = pos;

// ---- 版本 ----
function parseVersion(v) {
  if (!/^\d+(\.\d+)*$/.test(v)) return null;
  return v.split(".").map(Number);
}
function cmpVersion(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
const versions = {};
for (const tok of versionsArg.split(/[\s,]+/).filter(Boolean)) {
  const m = tok.match(/^([A-Za-z][\w-]*)=(.+)$/);
  if (!m) die(`--versions 的「${tok}」不是 鍵=版本`);
  const v = parseVersion(m[2]);
  if (!v) die(`--versions 的「${tok}」版本不是數字（例：4.0）`);
  versions[m[1].toLowerCase()] = v;
}

// 回傳 "yes"、"no" 或 "unknown"（有條件的鍵沒給版本）
function applies(cond) {
  if (!cond || cond === "-") return "yes";
  let unknown = false;
  for (const c of cond.split(/\s+/).filter(Boolean)) {
    const m = c.match(/^([A-Za-z][\w-]*)(>=|<=|=|>|<)(\d+(?:\.\d+)*)$/);
    if (!m) return { error: `適用條件「${c}」格式不對（例：boot>=3.4）` };
    const have = versions[m[1].toLowerCase()];
    if (!have) {
      unknown = true;
      continue;
    }
    const d = cmpVersion(have, parseVersion(m[3]));
    const ok = { ">=": d >= 0, "<=": d <= 0, "=": d === 0, ">": d > 0, "<": d < 0 }[m[2]];
    if (!ok) return "no";
  }
  return unknown ? "unknown" : "yes";
}

// ---- glob ----
function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (ch === "?") re += "[^/]";
    else re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`, "i");
}

// ---- 規則檔 ----
let text;
try {
  text = readFileSync(rulesPath, "utf8");
} catch (e) {
  die(`讀不到規則檔 ${rulesPath}：${e.message}`);
}
const rules = [];
text.split(/\r?\n/).forEach((line, idx) => {
  if (!line.trim() || line.startsWith("#")) return;
  const cols = line.split("\t");
  if (cols[0] === "代號") return;
  if (cols.length !== 5) die(`規則檔第 ${idx + 1} 行要有 5 欄（代號、檔案 glob、適用、regex、說明），實際 ${cols.length} 欄`);
  const [id, glob, cond, pattern, note] = cols.map((c) => c.trim());
  let regex;
  try {
    regex = pattern.startsWith("(?i)") ? new RegExp(pattern.slice(4), "i") : new RegExp(pattern);
  } catch (e) {
    die(`規則檔第 ${idx + 1} 行（${id}）的 regex 不合法：${e.message}`);
  }
  const ap = applies(cond);
  if (typeof ap === "object") die(`規則檔第 ${idx + 1} 行（${id}）：${ap.error}`);
  rules.push({ id, file: globToRegExp(glob), applies: ap, regex, note });
});
const active = rules.filter((r) => r.applies !== "no");

// ---- diff ----
const g = (...a) => spawnSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
for (const ref of [base, head]) {
  const r = g("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  if (r.status !== 0) die(`解不開 ref「${ref}」（repo：${repo}）`);
}
const d = g("-c", "core.quotePath=false", "diff", "-U0", "--no-color", "--no-ext-diff", "-M", `${base}...${head}`);
if (d.status !== 0) die(`git diff 失敗：${d.stderr.trim()}`);

const hits = [];
let file = null;
let lineNo = 0;
let inHeader = false; // diff --git 到第一個 @@ 之間是檔頭；內容行開頭的 +++ 不能當成檔頭
for (const line of d.stdout.split("\n")) {
  if (line.startsWith("diff --git")) {
    inHeader = true;
    file = null;
    continue;
  }
  if (inHeader) {
    if (line.startsWith("+++ ")) {
      const p = line.slice(4);
      file = p === "/dev/null" ? null : p.replace(/^"?b\//, "").replace(/"$/, "");
    }
    if (!line.startsWith("@@")) continue;
    inHeader = false;
  }
  const h = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
  if (h) {
    lineNo = Number(h[1]);
    continue;
  }
  if (!file) continue;
  if (line.startsWith("+")) {
    const content = line.slice(1);
    for (const r of active) {
      if (r.file.test(file) && r.regex.test(content)) {
        const shown = content.trim().slice(0, 160);
        hits.push(`${file}:${lineNo}\t${r.id}${r.applies === "unknown" ? "?" : ""}\t${r.note}\t${shown}`);
      }
    }
    lineNo++;
  }
}

for (const h of hits) process.stdout.write(`${h}\n`);
process.stdout.write(`# 快篩：規則 ${active.length}/${rules.length} 條適用，命中 ${hits.length} 處\n`);
process.exit(hits.length ? 1 : 0);
