#!/usr/bin/env node
// review-yellow.mjs — 彙整累積的「已裁決不修」：從草稿區各項目的 review-S<X>.md 與 review-FINAL.md 收集，給里程碑 Gate 判斷有沒有疊成結構債。
//
// 用法：
//   node review-yellow.mjs [--scratch <草稿區>] [--slug <名稱或前綴*>]… [--all]
//
// --scratch：草稿區目錄；預設為目前目錄往上找到的 .scratch，找不到就用 ./.scratch
// --slug：只看這些項目（目錄名），結尾 * 表示前綴，例如 --slug "m2-*"；可重複
// --all：連只標 🟢 的條目也列出（預設略過，只計數）
//
// 收集規則：標題（任何層級）含「不修」的段落，到下一個標題為止的頂層清單項目（- 或 1.）連同縮排的續行算一則。
// 略過：內容是「無」的項目、以 ~~ 開頭（已劃掉、後來修了）的項目。
// 分級取條目裡第一個出現的 🔴／🟡／🟢；條目沒標時沿用段落標題標的分級（例如「已裁決不修（🟢，不動）」），都沒有記「未標分級」。條目上方最近的「第 N 輪」標題記為輪次。
//
// 輸出 Markdown：摘要、「反覆出現的檔案」（同一個檔名出現在兩個以上項目的條目裡）、各項目的條目。
// 結束代碼：0 成功（有沒有條目都是 0）；2 用法錯誤或草稿區不存在。

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

function die(msg) {
  process.stderr.write(`review-yellow：${msg}\n`);
  process.exit(2);
}
const USAGE = 'node review-yellow.mjs [--scratch <草稿區>] [--slug <名稱或前綴*>]… [--all]';

const args = process.argv.slice(2);
let scratch = null;
const slugs = [];
let all = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--scratch" || a === "--slug") {
    if (i + 1 >= args.length) die(`${a} 缺值。用法：${USAGE}`);
    const v = args[++i];
    if (a === "--scratch") scratch = v;
    else slugs.push(...v.split(",").map((s) => s.trim()).filter(Boolean));
  } else if (a === "--all") all = true;
  else die(`不認得的參數 ${a}。用法：${USAGE}`);
}

function defaultScratch() {
  let d = process.cwd();
  while (path.dirname(d) !== d) {
    if (path.basename(d) === ".scratch") return d;
    d = path.dirname(d);
  }
  return path.join(process.cwd(), ".scratch");
}
scratch = path.resolve(scratch ?? defaultScratch());
if (!existsSync(scratch) || !statSync(scratch).isDirectory()) die(`草稿區不存在：${scratch}`);

const slugMatch = (name) =>
  slugs.length === 0 || slugs.some((s) => (s.endsWith("*") ? name.startsWith(s.slice(0, -1)) : name === s));

// ---- 解析一份審查紀錄 ----
const SEV = ["🔴", "🟡", "🟢"];
function severity(text, fallback = "未標分級") {
  let best = null;
  let at = Infinity;
  for (const s of SEV) {
    const i = text.indexOf(s);
    if (i >= 0 && i < at) {
      at = i;
      best = s;
    }
  }
  return best ?? fallback;
}
const isNone = (t) => /^[（(]?\s*無\s*[）)]?\s*[。．.]?$/.test(t) || /^無[（(，,。]/.test(t);

function parse(text) {
  const items = [];
  let round = null;
  let inSection = false;
  let sectionSev = "未標分級";
  let cur = null;
  const flush = () => {
    if (cur) {
      const t = cur.join(" ").replace(/\s+/g, " ").trim();
      if (t && !isNone(t) && !t.startsWith("~~")) items.push({ round, text: t, sev: severity(t, sectionSev) });
    }
    cur = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flush();
      const r = h[2].match(/第\s*(\d+)\s*輪/);
      if (r) round = Number(r[1]);
      inSection = h[2].includes("不修");
      sectionSev = severity(h[2]);
      continue;
    }
    if (!inSection) continue;
    const top = line.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (top) {
      flush();
      cur = [top[1]];
    } else if (cur && /^\s+\S/.test(line)) {
      cur.push(line.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, ""));
    } else if (!line.trim()) {
      // 空行：清單項目之間允許空行，不結束段落
    } else if (cur) {
      flush();
    }
  }
  flush();
  return items;
}

// 條目裡提到的檔名：反引號內帶副檔名的字串，取最後一段檔名（去掉 :行號）
function fileNames(text) {
  const out = new Set();
  for (const m of text.matchAll(/`([^`\s]+)`/g)) {
    const base = m[1].split("/").pop().replace(/:\d+(?:[-–]\d+)?$/, "");
    if (/^[\w.-]+\.[A-Za-z]{1,6}$/.test(base)) out.add(base);
  }
  return [...out];
}

// ---- 收集 ----
const slugDirs = readdirSync(scratch, { withFileTypes: true })
  .filter((d) => d.isDirectory() && slugMatch(d.name))
  .map((d) => d.name)
  .sort();

let files = 0;
const counts = { "🔴": 0, "🟡": 0, "未標分級": 0, "🟢": 0 };
let skippedGreen = 0;
const bySlug = new Map();
const fileRefs = new Map(); // 檔名 → Set(slug/review)
for (const slug of slugDirs) {
  const dir = path.join(scratch, slug);
  const reviews = readdirSync(dir)
    .filter((f) => /^review-(?:S[\w-]*|FINAL)\.md$/.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  for (const f of reviews) {
    files++;
    const items = parse(readFileSync(path.join(dir, f), "utf8"));
    for (const it of items) {
      const sev = it.sev;
      counts[sev]++;
      if (sev === "🟢" && !all) {
        skippedGreen++;
        continue;
      }
      const where = `${slug}/${f.replace(/\.md$/, "")}`;
      if (!bySlug.has(slug)) bySlug.set(slug, []);
      bySlug.get(slug).push({ review: f.replace(/\.md$/, ""), ...it });
      for (const n of fileNames(it.text)) {
        if (!fileRefs.has(n)) fileRefs.set(n, new Map());
        fileRefs.get(n).set(where, slug);
      }
    }
  }
}

// ---- 輸出 ----
const listed = [...bySlug.values()].reduce((n, xs) => n + xs.length, 0);
const out = [];
out.push(`# 累積的已裁決不修`);
out.push("");
out.push(
  `草稿區 \`${scratch}\`${slugs.length ? `（項目：${slugs.join("、")}）` : ""}：${slugDirs.length} 個項目、${files} 份審查紀錄，` +
    `列出 ${listed} 則（🔴 ${counts["🔴"]}、🟡 ${counts["🟡"]}、未標分級 ${counts["未標分級"]}` +
    `${all ? `、🟢 ${counts["🟢"]}` : ""}）${all ? "" : `；略過只標 🟢 的 ${skippedGreen} 則（--all 列出）`}。`,
);
out.push("");
out.push("## 反覆出現的檔案（兩個以上項目）");
out.push("");
const repeated = [...fileRefs.entries()]
  .map(([name, m]) => ({ name, wheres: [...m.keys()], slugs: new Set(m.values()) }))
  .filter((x) => x.slugs.size >= 2)
  .sort((a, b) => b.slugs.size - a.slugs.size || a.name.localeCompare(b.name));
if (repeated.length === 0) out.push("- 無");
for (const r of repeated) out.push(`- \`${r.name}\`（${r.slugs.size} 個項目）：${r.wheres.join("、")}`);
out.push("");
out.push("## 各項目");
for (const [slug, items] of bySlug) {
  out.push("");
  out.push(`### ${slug}`);
  out.push("");
  for (const it of items) {
    const t = it.text.length > 240 ? `${it.text.slice(0, 240)}…` : it.text;
    out.push(`- ${it.review}${it.round ? ` 第 ${it.round} 輪` : ""} · ${it.sev} · ${t}`);
  }
}
if (bySlug.size === 0) {
  out.push("");
  out.push("- 無");
}
process.stdout.write(out.join("\n") + "\n");
