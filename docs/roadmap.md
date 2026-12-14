# 新工作流路線圖

> 一頁看懂：**最終目標是什麼、做到哪一步、下一步是什麼**。每完成一項就在這裡打勾。
> 詳細的決定與理由在 [workflow-discussion.md](./workflow-discussion.md)（第 6 節決策紀錄、第 8 節實作藍圖、第 9 節交接）。
> 最後更新：2026-12-14（階段 1 實跑完成）

## 目前位置

**▶ 階段 1：依實跑報告修 skill**（實跑已完成：M2-00b，印記包住遠端驗證兩次皆相符；報告在 ai-nexus worktree `m2-00b-0009d4` 的 `.scratch/m2-00b/phase1-validation.md`）

下一步：修報告第 7 節的改善點 → 使用者跑第 2 輪定點演練 → 合併 shan-skills PR → 換新的協調 session → 進階段 2。

## 最終目標

讓 AI **長期自動開發**，同時**省工**而且**產出高品質**。完成後才瘦身 ai-nexus 的 plan.md、開始 M2 開發。

| 目標 | 怎麼算達成 | M1 的基準 |
|---|---|---|
| 省工 | 每個計畫項目使用者只介入約 3 次：風險分級點頭、驗收條件清單、項目閘門（含 push）；其餘只在停下條件時 | 協調者端 142 則訊息，大多是傳話；每個任務介入 4～5 次 |
| 高品質 | 出題與答題分開（驗收先行）；commit 的內容都有驗證印記；審查反覆抓到的模式變成機器檢查 | 測試假綠 11 次；審查修正 commit 占 27%；驗證與 commit 對不上 5 次 |
| 可長期自動 | 自動模式跑指定範圍，只在停下條件或範圍結束時找人；協調者每完成一個項目自動換手 | 協調者壓縮約 13 次、要使用者提醒才換手 |

## 階段 checklist

每個階段完成後，都要在 ai-nexus 用 **M2 第 0 步的驗證基礎建設項目**實跑一次，才進下一階段。

### 階段 0：小修正 ✅

- [x] 第 2 輪審查定點修正（M1 範圍為空 12 次）
- [x] `deny_push` 與 PowerShell 護欄
- [x] 審查清單三個缺陷（字數上限、規範面資訊斷層、diff 外查證）
- [x] golden diffs 審查命中率評測
- [x] ai-nexus 實跑（M2-00a，已合併）
- [x] 依實跑報告修 5 個改善點
- [ ] 第 2 輪定點演練：M2-00b 有修正 commit，待使用者在 worktree 執行 `/shan-skills:shan-code-review m2-00b S1 cea2071`

### 階段 1：驗證印記 ◀ 進行中

- [x] `scripts/verify-stamp.sh`（run／check）與 21 個測試
- [x] shan-implement：驗證經印記、commit 後比對、勾選須有印記與實跑證據
- [x] shan-code-review：fork 自行比對印記
- [x] 草稿區契約登記印記檔
- [x] ai-nexus 實跑（M2-00b：印記包住 `verify-remote.ps1` 兩次皆通過、commit 後比對相符、fork 自行比對；備援 `verify-queue.ps1` 未觸發）
- [ ] 依實跑報告修 skill
- [ ] 合併 shan-skills PR（`feat/workflow-v3-phase1`）

### 階段 2：spec 層與風險分級

- [ ] **待決**：計畫項目格式（風險等級、驗收條件放哪裡）是否在本階段定案
- [ ] design 三層（shan-to-spec、格式預設）
- [ ] spec-qa 檢查第 3 層內容
- [ ] 風險等級欄位；config 樣板加風險觸發條件與 J 節
- [ ] ai-nexus 實跑

### 階段 3：驗收先行

- [ ] 驗收棒（新 skill 或 shan-implement 的驗收模式）：驗收測試、紅燈檢查、驗收條件清單、`demo.md`
- [ ] shan-plan：地圖第一棒是驗收棒
- [ ] 實作期間以 guard 鎖住驗收測試，驗收有錯走開票
- [ ] 需求面審查改為核對驗收測試與 spec
- [ ] ai-nexus 實跑

### 階段 3b：審查第三軸（可與 2、3 並行）

- [ ] 「執行期與安全」審查者，高風險時加開
- [ ] Spring Boot 審查包（依版本載入、每條標明能否機器化）
- [ ] golden diffs 加高風險案例
- [ ] ai-nexus Gate 補「累積的不修 🟡」檢查（專案端）

### 階段 4：技術顧問升級（可與 2、3 並行）

- [ ] 去錨定、固定最強模型、「列出／只記錄」分級、四類交回
- [ ] 盲測校準做法（每個里程碑約 5 則）

### 階段 5：協調者

- [ ] 依討論紀錄改寫 `coordinate-spec.md`
- [ ] `shan-coordinate`：前置批次、自動模式範圍、派工、回報檔、`state.md`、每項目換手、依風險的項目閘門、`pending-sync.md`、推播
- [ ] 草稿區契約補上 `state.md`、回報檔、`pending-sync.md`
- [ ] 回歸 eval：sub session 依 brief 自行呼叫 shan-implement
- [ ] ai-nexus 實跑

### 全部完成之後

- [ ] 瘦身 ai-nexus 的 `docs/plan.md`（約 236KB；第 7 節進度紀錄占一半），搬成新的計畫項目格式
- [ ] 開始 M2 開發

## 其他待處理（不擋主線）

- [ ] golden diffs 補較難的案例（現有案例基準就 8/8，量不出改善）
- [ ] ai-nexus F1：`long` 型別的網址參數同樣接受全形數字，要不要另開項目由使用者決定
- [ ] Antigravity 版移植（主版本在 ai-nexus 實跑過後）
