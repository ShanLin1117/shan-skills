# 新工作流路線圖

> 一頁看懂：**最終目標是什麼、做到哪一步、下一步是什麼**。每完成一項就在這裡打勾。
> 詳細的決定與理由在 [workflow-discussion.md](./workflow-discussion.md)（第 6 節決策紀錄、第 8 節實作藍圖、第 9 節交接）。
> 最後更新：2026-12-14（階段 4 完成，待 push 與合併）

## 目前位置

**▶ 階段 4 完成，待 push 與合併**（shan-skills `feat/workflow-v3-phase4`，從 `master` 分出；階段 1、2、3 已合併：PR #12、#13、#14）

階段 3 回顧：M2-00d 實跑走完 spec → S0 → S1 → S2，驗收 114 案例全綠；鎖定探針揭露 worktree 裡 hook 專案根的錯誤，已修。依報告的裁決：實作中更正 spec 由項目最後一棒收尾同步；驗收測試可借用產生輸入的共用元件，列清單、不鎖。

開工決定（2026-12-14，使用者）：分兩段呼叫去錨定、顧問固定 `fable`、決策依影響分「列出／只記錄」、盲測做成腳本；實跑標的 F2。

實跑結果（M2-00e）：5 則決策都分兩段、SendMessage 續傳同一顧問成功；1 則顧問與實作者傾向不同（AD3），但它屬於擴大涵蓋、應交回；盲測只答得出 1 題（問卷缺情境）。依報告的裁決（2026-12-14，使用者）：範圍或完成標準沒列出的新對象、新檢查方式一律交回。

下一步：使用者同意後 push `feat/workflow-v3-phase4` 並開 PR、合併；之後階段 3b 與 5 的順序由使用者決定。

ai-nexus 端待使用者處理：M2-00e 的 MR（`claude/m2-00e-timezone-rule-f2c268` → `main`，遠端 `58b5922`）待合併；`risk_high_paths` 的 `iam/**` 偏寬，依「寧寬勿漏」先不改，累積異議再調（M2-00d 的 S1 也因 `iam/**` 升為高風險）。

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
- [x] 第 2 輪定點演練（M2-00b：定點 `cea2071`，範圍 `cea2071...d5ba967` 非空）

### 階段 1：驗證印記 ✅

- [x] `scripts/verify-stamp.sh`（run／check）與 21 個測試
- [x] shan-implement：驗證經印記、commit 後比對、勾選須有印記與實跑證據
- [x] shan-code-review：fork 自行比對印記
- [x] 草稿區契約登記印記檔
- [x] ai-nexus 實跑（M2-00b：印記包住 `verify-remote.ps1` 兩次皆通過、commit 後比對相符、fork 自行比對；備援 `verify-queue.ps1` 未觸發）
- [x] 依實跑報告修 skill（舊印記保留、完整 log、勾選條文、交接附路徑與印記、審查以相符印記代替驗證結果、草稿區每個 checkout 一份）
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase1`，PR #12）

### 階段 2：spec 層與風險分級 ✅

- [x] 計畫項目格式：本階段只定風險等級，寫在計畫項目上；驗收條件清單位置留到階段 3（決定 2-4）
- [x] 設計定案：config 維持 v2、新節選填；觸發路徑 glob 放 `guard.yaml`；本階段就接上審查輪數與升級偵測；tasks 回指驗收測試延到階段 3（決定 2-5～2-8）
- [x] design 三層（`docs/design-layers.md`、shan-to-spec、格式預設）
- [x] spec-qa 檢查第 3 層內容（閘門 1b）
- [x] config 樣板：A 節計畫檔、J 節決策委派、K 節風險分級；guard 樣板 `risk_high_paths`；shan-setup 會問
- [x] `scripts/risk-check.sh`（含 `--staged`）與測試
- [x] shan-implement：依風險決定第 2 輪、勾選前偵測升級（`--staged`，升級與勾選同一個 commit）
- [x] ai-nexus 實跑（M2-00c：風險讀取、升級偵測、第 2 輪依風險跳過都照規則；印記照常；`audit-log-query/design.md` 第 3 層 204 處、約占 25% 位元組）
- [x] 依實跑報告修 skill（偵測基底改本棒起點、修正 commit 重跑偵測、審查不自行判第 2 輪、`.full.log` 一併改名、風險行中低寫理由、glob 錨定正式程式碼、完成標準的涵蓋對象交回使用者、三層規則補 20 條邊界案例、面向分歧改名）
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase2`，PR #13）

### 階段 3：驗收先行

- [x] 驗收棒 `shan-acceptance`（S0）：驗收測試、紅燈檢查、停用標記、驗收條件清單 `acceptance.md`、`demo.md`、`_Acceptance:` 回指；commit 後自動審查、收尾鎖定；修訂模式
- [x] shan-plan：地圖第一棒是驗收棒（S0；沒有對外邊界記「不適用」）
- [x] 實作期間以 guard 鎖住驗收測試（`acceptance_manifests`，只放行刪停用標記行，19 個測試），驗收有錯走驗收票、由使用者解鎖
- [x] 需求面審查改為核對驗收測試與 spec（S0 審出題品質；實作棒只准刪自己任務的標記、找只為讓驗收變綠的特判）
- [x] 完成標準以指令或 grep 證明時，計畫項目要寫出指令與預期結果（M2-00c 報告改善點 5；有 spec 寫在清單「指令」列，沒寫就在確認任務時由使用者確認後補）
- [x] ai-nexus 實跑（M2-00d：S0 鎖定於 `a03cffd`，S1 `bc4ac97`、S2 `70babf9`；驗收 114 案例全綠；S0 未讀正式程式碼；紅燈檢查抓到 2 件 requirements 與現況不一致；S1、S2 只刪自己的標記；報告 `.scratch/m2-00d/phase3-validation.md`）
- [x] 依實跑報告修 skill（worktree 裡 hook 改以同 repo 的 worktree 為專案根，6 個測試；第 2 輪定點在沒有修正 commit 時改用本棒起點；手動輪由該視窗做完呼叫端待辦；項目最後一棒依票上修訂文字同步 spec；驗收可借用產生輸入的共用元件；紅燈檢查發現 requirements 不一致時的同步路徑與收尾回報；顧問裁決的 🟡 與修正 commit 一次核可；回報語言；`--allow` 多個路徑的錯誤提示）
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase3`，PR #14）

### 階段 3b：審查第三軸（可與 2、3 並行）

- [ ] 「執行期與安全」審查者，高風險時加開
  - 參考 CodeMender（借鏡：DevFest 2026 筆記，2026-12-14）：只審 diff 加往外一層呼叫端，沒改到的既有問題標 `[LEGACY / UNTOUCHED]` 不擋合併；🔴 要附重現方式（一個測試或一段請求），附不出來就降級
- [ ] Spring Boot 審查包（依版本載入、每條標明能否機器化）
  - 標成能機器化的條目改用 grep、ArchUnit 或 Semgrep 腳本快篩，AI 只審跨檔案語意與狀態機（借鏡：DevFest 2026 筆記，2026-12-14）
- [ ] golden diffs 加高風險案例
  - 出題方式改「時光機回測」（借鏡：DevFest 2026 筆記，2026-12-14）：從 ai-nexus git 歷史挑真實修過的 bug，切回修正前給審查者審；同題分提示難度（不提示／提示檔案／提示行數）；裁判分開判漏修、改過頭、改壞既有功能。一併解決「其他待處理」的 golden diffs 補較難案例
- [ ] ai-nexus Gate 補「累積的不修 🟡」檢查（專案端）

### 階段 4：技術顧問升級（可與 2、3 並行）

- [x] 去錨定（分兩段呼叫，SendMessage 續傳方案）、固定 `fable`、「列出／只記錄」分級、四類交回、委派範圍可擴大到協調層（決定 4-4～4-6）
- [x] 盲測校準做法：`scripts/advisor-blind-test.mjs`（抽題、隱藏答案、計分，16 個測試；ai-nexus 既有 93 則可抽），做法寫進 WORKFLOW.md（決定 4-7）
- [x] ai-nexus 實跑（M2-00e：計畫 `26603b2`、J 節改版 `786d8ce`、S1 `0fe4b4d`、審查修正 `58b5922`；5 則決策兩段呼叫皆成功，第 1 批 4 題約 6.7 分鐘；列出 2、只記錄 3；盲測 5 題只答 1 題；報告 `.scratch/m2-00e/phase4-validation.md`）
- [x] 依實跑報告修 skill（實作者筆記放專案外、🟡 的審查者推薦移到第二段、擴大涵蓋的交回判準、顧問回報寫模型 ID、等待時可做唯讀準備、Agent description 不分段；指令類完成標準在完整驗證前先跑、啟動中的驗證不中止；盲測問卷附出處與情境、去評語、去重複檔、`問題` 欄。未採用：config 更新稿改由 agent 代貼——屬實跑 brief 的安排，不是 skill 規則）

### 階段 5：協調者

- [ ] 依討論紀錄改寫 `coordinate-spec.md`
- [ ] `shan-coordinate`：前置批次、自動模式範圍、派工、回報檔、`state.md`、每項目換手、依風險的項目閘門、`pending-sync.md`、推播
- [ ] 草稿區契約補上 `state.md`、回報檔、`pending-sync.md`
- [ ] 回歸 eval：sub session 依 brief 自行呼叫 shan-implement
  - 實測（M2-00c）：`disable-model-invocation` 讓 sub session 的 Skill 工具拒絕呼叫，harness 也明說不得以其他方式複製流程；brief 不可寫「讀 SKILL.md 照做」的備援。目前只能由使用者在 sub session 輸入指令，協調者設計要決定：改 skill 設定、或把「使用者輸入」排進流程
- [ ] 設計時納入（借鏡：DevFest 2026 筆記，2026-12-14）：
  - 使用者核准綁 commit SHA，之後再推任何 commit 就作廢重審（比照印記綁 tree hash）
  - 依階段隔離權限：自動模式的寫入、push 等權限由 guard 依階段開關，不只靠 brief 文字
  - 逾時或工具故障時閘門擋下還是記錄後放行，依風險事先寫明（高風險擋下），寫進 config K 節
  - 中斷或額度耗盡的審查、子代理報告不得當成「沒有問題」
  - 少一層 LLM 轉述：session 之間用檔案交接；`state.md` 只記已確認的事實與決定，不記敘事、不帶過去的拒絕
- [ ] 設計時納入（借鏡：多 agent 協作架構圖，協調者與 Runtime 分層，2026-12-14）：
  - 狀態追蹤交給程式：任務生命週期（建立、派出、等待、閘門、完成）由一支確定性的腳本記錄狀態轉移，協調者只讀寫它的輸出、不在 context 裡記狀態（比照 `verify-stamp.sh`、`risk-check.sh`）；換手時新協調者讀狀態即可接上。M1 協調者壓縮約 13 次、要提醒才換手，根源是狀態全壓在 LLM 上
  - 閘門是任務的正式狀態：「等待人裁決」寫明原因與要問的問題，自動模式一律在此停下；決定 4-3 的推播掛在這個狀態上（擋工作的立即推、不擋的累積到項目閘門）
  - 跨 session 回報用固定欄位：回報檔定成棒次、commit、驗證印記、閘門狀態、待使用者處理的事等欄位，由狀態腳本直接讀，不靠協調者轉述子 session 的自由文字
  - 暫不借：不同廠牌的 worker 並行（Antigravity 移植另列）、協調者做需求分析（需求與 spec 是使用者的閘門）、多 worker 並行（先解決驗證隔離；ai-nexus 遠端驗證有鎖，同時跑會排隊）
- [ ] ai-nexus 實跑

### 全部完成之後

- [ ] 瘦身 ai-nexus 的 `docs/plan.md`（約 236KB；第 7 節進度紀錄占一半），搬成新的計畫項目格式
  - 使用者關切（2026-12-14）：plan.md 隨開發一路變大，到 M5～M7 時每個 session 的載入負擔；另外每個項目都改 plan.md，平行分支容易衝突（M2-00c 實跑時已碰到）
  - 可參考預編譯知識層的三層分法（借鏡：DevFest 2026 筆記，2026-12-14）：只增不改的原始紀錄、整理後的目前狀態、欄位規則；過時內容標 `superseded_by` 指向新版
  - 方向（待定案）：plan.md 只留規則、目前里程碑的項目索引；完成的里程碑封存成各自的檔；第 7 節進度紀錄改成只追加的獨立檔、不列入每棒必讀；目前位置改由協調者的 `state.md`（階段 5）承擔
- [ ] 開始 M2 開發

## 其他待處理（不擋主線）

- [ ] golden diffs 補較難的案例（現有案例基準就 8/8，量不出改善）
- [ ] ai-nexus F1：`long` 型別網址參數的全形數字已由 M2-00d 處理；M2-00a 的規則抓不到方法參考（`.map(Long::parseLong)`）那一半，要不要另開項目由使用者決定
- [x] ai-nexus F2：時區規則補齊寫死偏移、其他 `now()` 與舊日期型別（M2-00e，階段 4 實跑）
- [ ] ai-nexus M2-00e 後續：`Object.toString()`、`String.valueOf(date)` 規則抓不到（`.scratch/m2-00e/findings.md` F3），要不要補進範圍由使用者決定；`@Scheduled` 的 `zone` 不在範圍（F2）
- [x] ai-nexus M2-00c：IT 輪詢與等鎖輔助統一（C1）——已在階段 2 實跑完成，已合併進 `main`
- [ ] ai-nexus 本機紅綠迴圈成本：`./mvnw -o test -Dtest=<類別>` 每次約 3 分 20 秒、類別本身不到 1 秒（M2-00d 報告改善點 11，專案端）；config E 節記下「單元測試合併幾刀再跑」或改善啟動開銷
- [ ] 印記延伸：比對專案腳本的遠端快照 tree（M2-00b 報告第 7 節第 5 點，先觀察）
- [ ] Antigravity 版移植（主版本在 ai-nexus 實跑過後）
- [ ] 驗證印記擋「一個測試都沒跑到」：`verify-stamp.sh run` 目前不檢查 `Tests run: 0`，`-Dtest` 寫錯時印記照蓋，只能靠模型讀 log 發現（借鏡：DevFest 2026 筆記，2026-12-14）
- [ ] MUST 條文強制力盤點：列出各 SKILL.md 的 MUST／MUST NOT，標出哪些有 hook 或腳本把關、哪些只有文字，只有文字的列為機器化候選（借鏡：DevFest 2026 筆記，2026-12-14）
