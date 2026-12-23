// 累積「已裁決不修」彙整測試：在暫存目錄建草稿區，對 scripts/review-yellow.mjs 驗證各種情境。執行：node tests/review-yellow-test.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SCRIPT = path.join(REPO, "scripts", "review-yellow.mjs");
const ROOT = path.join(os.tmpdir(), `shan-yellow-sandbox-${process.pid}`);
const SC = path.join(ROOT, ".scratch");
process.on("exit", () => rmSync(ROOT, { recursive: true, force: true }));

rmSync(ROOT, { recursive: true, force: true });
const write = (rel, content) => {
  mkdirSync(path.dirname(path.join(SC, rel)), { recursive: true });
  writeFileSync(path.join(SC, rel), content);
};

write(
  "m2-01/review-S1.md",
  `## 第 1 輪 — 2026-12-01 — 範圍 a...b

**判定**：有問題已修正

### 已修正（修正 commit: abc）
- 🔴 這則已修，不該被收集

### 已裁決不修（使用者決定）
- 🟡 \`OrderService.java:42\` 重複的金額計算 — 理由：第三處出現再抽
- 🟢 命名偏好
- 無

### 有異議
- 這則不在不修段落

## 第 2 輪 — 2026-12-02 — 範圍 b...c

### 已裁決不修（使用者決定）
- 🟡 \`src/main/java/app/Clock.java\` 未注入時鐘
  理由是續行：沿用 Instant.now()
- ~~🟡 已劃掉的條目~~ 後來修了
`,
);
write(
  "m2-02/review-S1.md",
  `## 第 1 輪 — 2026-12-03 — 範圍 c...d

## 已裁決不修（🟢，不動）
1. 標題標了 🟢、條目沒標，沿用 🟢
2. 第二則沿用 🟢

### 已裁決不修
- Y2：沒有分級符號的條目
- 🟡 \`OrderService.java\` 交易邊界偏寬
`,
);
write("m2-02/review-S2.md", `## 第 1 輪\n\n### 已裁決不修（使用者決定）\n- （無）\n`);
write("m1-09/review-S1.md", `### 已裁決不修\n- 🟡 舊里程碑的條目\n`);
write("m2-03/notes.md", `### 已裁決不修\n- 🟡 不是審查紀錄，不收\n`);
write("fin/review-FINAL.md", `## 第 1 輪\n\n### 已裁決不修\n- 🟡 項目總審的條目\n`);
mkdirSync(path.join(SC, "m2-04"), { recursive: true });

const run = (args, cwd = ROOT) => spawnSync("node", [SCRIPT, ...args], { cwd, encoding: "utf8" });

let fails = 0;
function expect(name, cond, detail = "") {
  if (!cond) fails++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  ${detail}`}`);
}
const show = (r) => `rc=${r.status} out=${r.stdout} err=${r.stderr}`;

// 1. 預設：從目前目錄找 .scratch（這裡是 ROOT/.scratch）
let r = run([]);
expect("成功 → 結束代碼 0", r.status === 0, show(r));
expect("只收「不修」段落", !r.stdout.includes("這則已修") && !r.stdout.includes("不在不修段落"), show(r));
expect("收到 🟡 條目並標輪次", r.stdout.includes("- review-S1 第 1 輪 · 🟡 · 🟡 `OrderService.java:42` 重複的金額計算"), show(r));
expect("續行併進同一則", r.stdout.includes("未注入時鐘 理由是續行：沿用 Instant.now()"), show(r));
expect("也收項目總審 review-FINAL.md", r.stdout.includes("- review-FINAL 第 1 輪 · 🟡 · 🟡 項目總審的條目"), show(r));
expect("第 2 輪的條目標第 2 輪", /review-S1 第 2 輪 · 🟡 · 🟡 `src\/main\/java\/app\/Clock.java`/.test(r.stdout), show(r));
expect("「無」與「（無）」不算條目", !/· (無|（無）)$/m.test(r.stdout), show(r));
expect("劃掉的條目略過", !r.stdout.includes("已劃掉"), show(r));
expect("沒有分級符號 → 未標分級", r.stdout.includes("· 未標分級 · Y2：沒有分級符號的條目"), show(r));
expect("非審查紀錄的檔案不收", !r.stdout.includes("不是審查紀錄"), show(r));

// 2. 🟢：預設略過並計數（條目自己標的 1 則 + 沿用標題的 2 則）
expect("預設不列 🟢", !r.stdout.includes("命名偏好") && !r.stdout.includes("沿用 🟢"), show(r));
expect("摘要寫出略過的 🟢 則數", r.stdout.includes("略過只標 🟢 的 3 則"), show(r));
expect(
  "摘要的計數",
  r.stdout.includes("6 個項目、5 份審查紀錄，列出 6 則（🔴 0、🟡 5、未標分級 1）"),
  show(r),
);

// 3. 反覆出現的檔案：OrderService.java 在 m2-01 與 m2-02（路徑與 :行號都去掉後比對）
expect(
  "同一檔名出現在兩個項目 → 列入反覆出現",
  r.stdout.includes("- `OrderService.java`（2 個項目）：m2-01/review-S1、m2-02/review-S1"),
  show(r),
);
expect("只出現在一個項目的不列", !/- `Clock\.java`（/.test(r.stdout), show(r));

// 4. --all 列出 🟢
r = run(["--all"]);
expect("--all 列出條目自己標的 🟢", r.stdout.includes("· 🟢 · 🟢 命名偏好"), show(r));
expect("--all 列出沿用標題的 🟢", r.stdout.includes("· 🟢 · 標題標了 🟢、條目沒標，沿用 🟢"), show(r));

// 5. --slug 前綴與精確名稱
r = run(["--slug", "m2-*"]);
expect("--slug m2-* 不含 m1", !r.stdout.includes("舊里程碑"), show(r));
r = run(["--slug", "m1-09"]);
expect("--slug 精確名稱", r.stdout.includes("舊里程碑") && !r.stdout.includes("OrderService"), show(r));
r = run(["--slug", "m2-01,m1-09"]);
expect("--slug 逗號分隔", r.stdout.includes("舊里程碑") && r.stdout.includes("重複的金額計算") && !r.stdout.includes("Y2"), show(r));
r = run(["--slug", "m9-*"]);
expect("沒有符合的項目 → 0 且寫「無」", r.status === 0 && r.stdout.includes("0 個項目") && r.stdout.trim().endsWith("- 無"), show(r));

// 6. --scratch 與從草稿區內部執行
r = run(["--scratch", SC], os.tmpdir());
expect("--scratch 指定草稿區", r.status === 0 && r.stdout.includes("重複的金額計算"), show(r));
r = run([], path.join(SC, "m2-01"));
expect("在草稿區子目錄執行 → 往上找到 .scratch", r.status === 0 && r.stdout.includes("重複的金額計算"), show(r));

// 7. 錯誤 → 2
r = run(["--scratch", path.join(ROOT, "nope")]);
expect("草稿區不存在 → 2", r.status === 2 && r.stderr.includes("草稿區不存在"), show(r));
r = run(["--bogus"]);
expect("不認得的參數 → 2", r.status === 2, show(r));
r = run(["--slug"]);
expect("--slug 缺值 → 2", r.status === 2, show(r));

console.log(fails ? `\n${fails} 個失敗` : "\n全部通過");
process.exit(fails ? 1 : 0);
