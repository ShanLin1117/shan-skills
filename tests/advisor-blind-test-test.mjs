// 技術顧問盲測腳本測試：在暫存目錄放幾份 auto-decisions.md，驗證抽題、隱藏答案與計分。執行：node tests/advisor-blind-test-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "advisor-blind-test.mjs");
const SB = path.join(os.tmpdir(), `shan-blind-sandbox-${process.pid}`);
process.on("exit", () => rmSync(SB, { recursive: true, force: true }));
rmSync(SB, { recursive: true, force: true });
mkdirSync(SB, { recursive: true });

let fails = 0;
const expect = (name, ok, detail = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
};
const run = (...args) => spawnSync("node", [SCRIPT, ...args], { encoding: "utf8" });
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;

// 現行格式：含實作者傾向、獨立判斷、等級；另有無對立方案、交回、被更正、解析不了的條目
const NEW = `# 委派決策

## AD1 — 2026-12-14 — S1 — 共用判斷放哪個套件

- 類型：實作決策
- 問題：數字判斷要讓 web 與 audit 共用，放在哪一層
- 兩案：A 放 \`common.text\`；B 放 \`web\`（最小 patch，須交回）
- 實作者傾向：B
- 顧問獨立判斷：放 common；對應 A
- 顧問判定：照做 A — 依 design D6
- 等級：列出 — 與實作者傾向不同
- 實際做法：照 A
- 需要事後同步的文件：無

## AD2 — 2026-12-14 — S1 — 本棒做哪個任務

- 類型：確認任務
- 問題：本棒要做哪個任務
- 兩案：A 任務 1；B 無對立方案
- 顧問判定：照做 A — 與地圖一致
- 實際做法：照 A
- 需要事後同步的文件：無

## AD3 — 2026-12-14 — S2 — SpotBugs 排除

- 類型：實作決策
- 問題：SpotBugs 擋下表單 getter，要怎麼處理
- 兩案：A 加排除；B 改回直接綁定
- 實作者傾向：A
- 顧問獨立判斷：交回；對應 兩案都不是
- 顧問判定：交回使用者 — 放寬規則
- 實際做法：使用者裁決 A
- 需要事後同步的文件：無

## AD4 — 2026-12-14 — S2 — 測試命名

- 類型：實作決策
- 問題：新測試方法要怎麼命名
- 兩案：A 照既有慣例；B 改新命名；C 混用（不含評語的括號要留著）
- 實作者傾向：A
- 顧問判定：照做 A — 沿用既有寫法
- 等級：只記錄 — 只影響本棒內部
- 實際做法：照 A
- 需要事後同步的文件：無

## AD5 — 2026-12-14 — S2 — 被推翻的決策

- 類型：實作決策
- 問題：被推翻的那一題
- 兩案：A 甲；B 乙
- 顧問判定：照做 A — 理由
- 實際做法：照 A
- 需要事後同步的文件：無

## 更正 AD5 — 2026-12-14

- 使用者改成 B

## AD6 — 2026-12-14 — S3 — 判定寫法解析不了

- 類型：實作決策
- 問題：解析不了的那一題
- 兩案：A 甲；B 乙
- 顧問判定：照做：直接寫結論沒有代號
- 實際做法：照做
- 需要事後同步的文件：無
`;
// M1 試行時的舊格式：欄位名「判定」、選項以「／」分隔、標題沒有日期
const OLD = `## AD2 — 測試切入點（S1）
- 類型：測試切入點
- 兩案：A 照 design Testing Strategy／B 改用 \`MockMvc\`
- 判定：照做 B，理由很長
- 事後同步：無
`;
const f1 = path.join(SB, "item-a", "auto-decisions.md"), f2 = path.join(SB, "item-b", "auto-decisions.md");
const f1dup = path.join(SB, "wt", "item-a", "auto-decisions.md");   // worktree 裡同一份紀錄
for (const f of [f1, f2, f1dup]) mkdirSync(path.dirname(f), { recursive: true });
writeFileSync(f1, NEW);
writeFileSync(f2, OLD);
writeFileSync(f1dup, NEW.replace(/\n/g, "\r\n"));   // 換行不同也算同一份
const Q = path.join(SB, "blind.md"), KEY = path.join(SB, "blind.key.json");

// 1. 抽題：可抽的是 AD1、AD3、AD4（新）；舊格式 AD2 沒有「問題」欄，預設不抽；重複檔只算一份
let r = run("sample", Q, "--n", "10", "--seed", "t", f1, f2, f1dup);
expect("sample 成功", r.status === 0, show(r));
expect("可抽 3 題；解析不了 2、被更正 1、情境不足 1、重複的檔案 1",
  /3 題；可抽 3、解析不了 2、被更正過 1、情境不足 1、重複的檔案 1/.test(r.stdout), r.stdout);
let q = existsSync(Q) ? readFileSync(Q, "utf8") : "";
expect("問卷不含顧問判定、傾向、獨立判斷、等級與 AD 編號",
  q && !/顧問判定|實作者傾向|獨立判斷|等級|照做|AD\d/.test(q), q);
expect("問卷每題有出處與情境", /- 出處：item-a（S1）/.test(q) && /- 情境：數字判斷要讓 web 與 audit 共用/.test(q), q);
expect("選項的評語括號被拿掉、一般括號保留",
  /\*\*B\*\*：放 `web`\n/.test(q) && !/須交回/.test(q) && /\*\*C\*\*：混用（不含評語的括號要留著）/.test(q), q);
expect("答案檔存在且記下判定", existsSync(KEY) && /"verdict": "交回"/.test(readFileSync(KEY, "utf8")));
r = run("sample", Q, "--n", "10", "--seed", "t", "--include-thin", f1, f2);
q = readFileSync(Q, "utf8");
expect("--include-thin 一併抽舊格式，棒次取自標題括號、情境標明沒有寫",
  /4 題；可抽 4/.test(r.stdout) && /## Q\d+ — 測試切入點\n\n- 出處：item-b（S1）/.test(q) && /紀錄沒有寫情境/.test(q) && /\*\*B\*\*：改用 `MockMvc`/.test(q), show(r) + q);

// 2. 同一個種子抽出同一組題目
const before = q;
run("sample", Q, "--n", "2", "--seed", "same", f1, f2);
const a1 = readFileSync(Q, "utf8");
run("sample", Q, "--n", "2", "--seed", "same", f1, f2);
expect("同種子結果相同", a1 === readFileSync(Q, "utf8"));
expect("--n 限制題數", (a1.match(/^## Q\d+/gm) || []).length === 2, a1);

// 3. --level 只抽該等級
r = run("sample", Q, "--n", "10", "--seed", "t", "--level", "列出", f1);
expect("--level 列出只抽 AD1", r.status === 0 && /1 題/.test(r.stdout) && /共用判斷放哪個套件/.test(readFileSync(Q, "utf8")), show(r));

// 4. 計分：重新抽全部（含舊格式），依答案檔逐題作答——前兩題答對、第三題答錯、第四題跳過
run("sample", Q, "--n", "10", "--seed", "t", "--include-thin", f1, f2);
const { key } = JSON.parse(readFileSync(KEY, "utf8"));
let filled = readFileSync(Q, "utf8");
key.forEach((k, i) => {
  const ans = i < 2 ? (k.verdict === "交回" ? "交回使用者" : k.verdict.toLowerCase()) : i === 2 ? (k.verdict === "Z" ? "A" : "Z") : "跳過";
  filled = filled.replace(new RegExp(`(## Q${k.q} [\\s\\S]*?你的選擇：)`), `$1${ans}`);
});
writeFileSync(Q, filled);
r = run("score", Q);
expect("score 成功", r.status === 0, show(r));
expect("作答 3／4、與顧問一致 2／3", /作答 3／4/.test(r.stdout) && /與顧問一致：2／3（67%）/.test(r.stdout), r.stdout);
expect("小寫代號與「交回使用者」也算", /一致/.test(r.stdout));
expect("寫出結果檔並附出處", existsSync(path.join(SB, "blind.result.md")) && /出處/.test(readFileSync(path.join(SB, "blind.result.md"), "utf8")));

// 5. 錯誤情境
r = run("sample", Q, "--n", "5", path.join(SB, "nope.md"));
expect("找不到 auto-decisions.md 為用法錯誤（2）", r.status === 2, show(r));
const empty = path.join(SB, "empty.md");
writeFileSync(empty, "# 委派決策\n");
r = run("sample", Q, empty);
expect("沒有可抽的題目時結束代碼 1", r.status === 1, show(r));
rmSync(KEY);
r = run("score", Q);
expect("沒有答案檔時結束代碼 1", r.status === 1, show(r));
r = run("bogus");
expect("不認得的子指令為用法錯誤（2）", r.status === 2, show(r));

console.log(fails === 0 ? "\n全部通過" : `\n失敗 ${fails} 項`);
process.exit(fails === 0 ? 0 : 1);
