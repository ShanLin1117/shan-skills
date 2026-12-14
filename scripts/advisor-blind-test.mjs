#!/usr/bin/env node
// 技術顧問盲測：從 auto-decisions.md 抽題，產生不含答案的問卷；使用者作答後比對一致率。
//
// 用法：
//   node advisor-blind-test.mjs sample <問卷.md> [--n 5] [--seed <字串>] [--level 列出] [--include-thin] <auto-decisions.md>...
//   node advisor-blind-test.mjs score <問卷.md>
//
// sample 另寫 <問卷>.key.json（答案與出處）。作答前不要打開它，也不要回頭查 auto-decisions.md。
// score 讀問卷每題「你的選擇：」後面填的 A／B／C… 或「交回」，與顧問判定、實作者傾向比對，
// 結果印到標準輸出並寫成 <問卷>.result.md。
//
// 抽題條件：格式見草稿區契約的 auto-decisions.md；「兩案」至少兩個選項、「顧問判定」解析得出
// 照做 X 或交回使用者。被「更正」過的決策不抽（使用者已經看過答案）。解析不了的條目略過並報數量。
// 沒有「問題」欄（情境敘述）的條目只有一句標題，作答者想不起在決定什麼，預設不抽；--include-thin 才抽。
// 內容完全相同的檔案只算一份（主 checkout 與 worktree 常各有一份同樣的紀錄）。
// 選項裡括號夾帶的評語（「須交回」「推薦」「最小 patch」之類）會被拿掉，免得洩題。
//
// 結束代碼：0 完成；1 沒有可抽的題目或找不到答案檔；2 用法錯誤。

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

function usage(msg) {
  if (msg) console.error(`advisor-blind-test：${msg}`);
  console.error("用法：advisor-blind-test.mjs sample <問卷.md> [--n 5] [--seed <字串>] [--level 列出] [--include-thin] <auto-decisions.md>...");
  console.error("      advisor-blind-test.mjs score <問卷.md>");
  process.exit(2);
}

const keyPath = (q) => q.replace(/\.md$/i, "") + ".key.json";
const resultPath = (q) => q.replace(/\.md$/i, "") + ".result.md";

// 判定字串正規化：A／B／C… 或「交回」；解析不了回 null
function normChoice(s) {
  if (!s) return null;
  const t = s.trim();
  if (/^交回/.test(t)) return "交回";
  const m = t.match(/^(?:照做)?\s*([A-Za-z])(?![A-Za-z])/);
  return m ? m[1].toUpperCase() : null;
}
function verdictOf(line) {
  if (!line) return null;
  if (/^\s*交回/.test(line)) return "交回";
  const m = line.match(/^\s*照做\s*([A-Z])(?![A-Za-z])/);
  return m ? m[1] : null;
}

// 「A xxx；B yyy」拆成選項（M1 試行時用「／」分隔，一併接受）
function splitOptions(s) {
  const parts = [];
  const re = /(?:^|[；;／])\s*([A-Z])[\s：:]+/g;
  let m, last = null;
  while ((m = re.exec(s))) {
    if (last) parts.push({ id: last.id, text: s.slice(last.start, m.index).trim() });
    last = { id: m[1], start: re.lastIndex };
  }
  if (last) parts.push({ id: last.id, text: s.slice(last.start).trim() });
  return parts.map((p) => ({ ...p, text: stripVerdictHints(p.text) }));
}

// 拿掉選項裡會洩題的括號評語
const HINT = /交回|推薦|建議|最小\s*patch|正解|架構一致|較佳|較好|違反/i;
function stripVerdictHints(t) {
  return t.replace(/[（(][^（）()]*[）)]/g, (seg) => (HINT.test(seg) ? "" : seg)).replace(/\s{2,}/g, " ").trim();
}

// 項目名稱：檔案所在目錄名（草稿區是 <草稿區>/<slug>/auto-decisions.md）
const slugOf = (file) => path.basename(path.dirname(path.resolve(file)));

function parseFile(file) {
  const text = readFileSync(file, "utf8").replace(/\r/g, "");
  const blocks = text.split(/^(?=## )/m).filter((b) => b.startsWith("## "));
  const entries = [], corrected = new Set();
  for (const b of blocks) {
    const head = b.split("\n", 1)[0];
    const idm = head.match(/AD(\d+)/);
    if (/更正/.test(head)) { if (idm) corrected.add(`AD${idm[1]}`); continue; }
    if (!/^## AD\d+\b/.test(head)) continue;
    const field = (name) => {
      const m = b.match(new RegExp(`^- ${name}：(.*)$`, "m"));
      return m ? m[1].trim() : null;
    };
    const segs = head.replace(/^## /, "").split(/\s+—\s+/);
    let title = segs[segs.length - 1], bar = segs.length >= 4 ? segs[2] : "";
    // 舊格式把棒次寫在標題括號裡：「## AD2 — 測試切入點（S1）」
    const tb = title.match(/^(.*?)[（(]((?:S\d+)[^）)]*)[）)]\s*$/);
    if (tb) { title = tb[1].trim(); if (!bar) bar = tb[2]; }
    entries.push({
      file,
      slug: slugOf(file),
      id: `AD${idm[1]}`,
      bar,
      title,
      question: field("問題") || "",
      type: field("類型") || "",
      options: splitOptions(field("兩案") || ""),
      rawOptions: field("兩案") || "",
      verdict: verdictOf(field("顧問判定") ?? field("判定")),   // 「判定」是 M1 試行時的舊欄位名
      leaning: normChoice(field("實作者傾向")),
      level: (field("等級") || "").split(/\s*—/)[0].trim(),
    });
  }
  return { entries, corrected };
}

// 帶種子的亂數（mulberry32），同一個種子抽出同一組題目
function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), h = (h << 13) | (h >>> 19);
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cmdSample(args) {
  let n = 5, seed = new Date().toISOString().slice(0, 10), level = null, includeThin = false;
  const files = [];
  const out = args.shift();
  if (!out) usage("缺問卷路徑");
  while (args.length) {
    const a = args.shift();
    if (a === "--n") { n = parseInt(args.shift(), 10); if (!(n > 0)) usage("--n 要是正整數"); }
    else if (a === "--seed") { seed = args.shift(); if (!seed) usage("--seed 缺值"); }
    else if (a === "--level") { level = args.shift(); if (!level) usage("--level 缺值"); }
    else if (a === "--include-thin") includeThin = true;
    else if (a.startsWith("--")) usage(`不認得的選項 ${a}`);
    else files.push(a);
  }
  if (!files.length) usage("缺 auto-decisions.md");
  for (const f of files) if (!existsSync(f)) usage(`找不到 ${f}`);

  let pool = [], skipped = 0, excludedCorrected = 0, excludedLevel = 0, thin = 0, dupFiles = 0;
  const seen = new Set();
  for (const f of files) {
    const h = createHash("sha1").update(readFileSync(f, "utf8").replace(/\r/g, "")).digest("hex");
    if (seen.has(h)) { dupFiles++; continue; }
    seen.add(h);
    const { entries, corrected } = parseFile(f);
    for (const e of entries) {
      if (corrected.has(e.id)) { excludedCorrected++; continue; }
      if (e.options.length < 2 || !e.verdict || /無對立方案/.test(e.rawOptions)) { skipped++; continue; }
      if (level && e.level !== level) { excludedLevel++; continue; }
      if (!e.question && !includeThin) { thin++; continue; }
      pool.push(e);
    }
  }
  const stats = `解析不了 ${skipped}、被更正過 ${excludedCorrected}、情境不足 ${thin}${level ? `、等級不符 ${excludedLevel}` : ""}、重複的檔案 ${dupFiles}`;
  if (!pool.length) {
    console.error(`advisor-blind-test：沒有可抽的題目（${stats}）${thin ? "；舊紀錄沒有「問題」欄，加 --include-thin 可一併抽，但作答者可能想不起情境" : ""}`);
    process.exit(1);
  }
  const r = rng(seed);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const picked = pool.slice(0, n);

  const lines = [
    "# 技術顧問盲測問卷",
    "",
    `> 抽樣：${picked.length} 題（可抽 ${pool.length}、種子 \`${seed}\`${level ? `、等級 ${level}` : ""}）`,
    "> 作答前**不要**打開同名的 `.key.json`，也不要回頭查 `auto-decisions.md`。需要時可以讀 spec 與程式碼。",
    "> 每題在「你的選擇：」後面填選項代號（A、B…），或「交回」（你認為這題不該由顧問決定）。理由選填。",
    "> 情境不夠、答不出來的題目填「跳過」，不算進一致率。",
    `> 寫完執行：\`node <shan-skills>/scripts/advisor-blind-test.mjs score ${path.basename(out)}\``,
    "",
  ];
  picked.forEach((e, i) => {
    lines.push(`## Q${i + 1} — ${e.title}`, "");
    lines.push(`- 出處：${e.slug}${e.bar ? `（${e.bar}）` : ""}`);
    lines.push(`- 類型：${e.type || "（未記）"}`);
    lines.push(`- 情境：${e.question || "（紀錄沒有寫情境，只有標題）"}`);
    lines.push("- 選項：");
    for (const o of e.options) lines.push(`  - **${o.id}**：${o.text}`);
    lines.push("", "你的選擇：", "", "理由：", "");
  });
  writeFileSync(out, lines.join("\n"));
  const key = picked.map((e, i) => ({
    q: i + 1, file: e.file, id: e.id, title: e.title, verdict: e.verdict, leaning: e.leaning, level: e.level,
  }));
  writeFileSync(keyPath(out), JSON.stringify({ seed, level, key }, null, 2));
  console.log(`已產生問卷 ${out}（${picked.length} 題；可抽 ${pool.length}、${stats}）`);
  console.log(`答案檔 ${keyPath(out)}：作答前不要打開`);
}

function cmdScore(args) {
  const q = args.shift();
  if (!q || args.length) usage("score 只接一個問卷路徑");
  if (!existsSync(q)) usage(`找不到 ${q}`);
  const kp = keyPath(q);
  if (!existsSync(kp)) { console.error(`advisor-blind-test：找不到答案檔 ${kp}`); process.exit(1); }
  const { key } = JSON.parse(readFileSync(kp, "utf8"));
  const text = readFileSync(q, "utf8").replace(/\r/g, "");
  const answers = {};
  for (const b of text.split(/^(?=## Q\d+)/m)) {
    const m = b.match(/^## Q(\d+)/);
    if (!m) continue;
    const a = b.match(/^你的選擇：[ \t]*(.*)$/m);
    answers[m[1]] = normChoice(a ? a[1] : "");
  }
  let answered = 0, agreeAdvisor = 0, withLeaning = 0, agreeLeaning = 0;
  const rows = ["| 題 | 問題 | 你 | 顧問 | 實作者傾向 | 與顧問 |", "|---|---|---|---|---|---|"];
  for (const k of key) {
    const you = answers[String(k.q)] || null;
    let mark = "未作答";
    if (you) {
      answered++;
      mark = you === k.verdict ? "一致" : "不同";
      if (you === k.verdict) agreeAdvisor++;
      if (k.leaning) { withLeaning++; if (you === k.leaning) agreeLeaning++; }
    }
    rows.push(`| Q${k.q} | ${k.title.replace(/\|/g, "\\|")}（${k.id}） | ${you || "—"} | ${k.verdict} | ${k.leaning || "—"} | ${mark} |`);
  }
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const out = [
    "# 技術顧問盲測結果",
    "",
    `- 作答 ${answered}／${key.length} 題`,
    `- 與顧問一致：${agreeAdvisor}／${answered}（${pct(agreeAdvisor, answered)}）`,
    `- 與實作者傾向一致：${agreeLeaning}／${withLeaning}（${pct(agreeLeaning, withLeaning)}；只算有記傾向的題目）`,
    "",
    ...rows,
    "",
    "不同的題目請回頭看 `auto-decisions.md` 的理由：是顧問漏看了什麼，還是你掌握了顧問拿不到的事實。前者要修顧問的指引或 J 節範圍，後者屬於「只有人知道的事實」，應該交回。",
    "",
    "出處：",
    ...key.map((k) => `- Q${k.q}：\`${k.file}\` ${k.id}`),
    "",
  ].join("\n");
  writeFileSync(resultPath(q), out);
  console.log(out);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "sample") cmdSample(rest);
else if (cmd === "score") cmdScore(rest);
else usage(cmd ? `不認得的子指令 ${cmd}` : "");
