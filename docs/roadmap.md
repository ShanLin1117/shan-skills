# 新工作流路線圖

> 一頁看懂：**最終目標是什麼、做到哪一步、下一步是什麼**。每完成一項就在這裡打勾。
> 詳細的決定與理由在 [workflow-discussion.md](./workflow-discussion.md)（第 6 節決策紀錄、第 8 節實作藍圖、第 9 節交接）。
> 最後更新：2026-12-15（階段 3b 已合併，shan-skills 階段 0～5 全部完成）

## 目前位置

**▶ shan-skills 階段 0～5 全部完成，下一步瘦身 ai-nexus 的 plan.md**（階段 1～5、3b 已合併：PR #12～#17）

階段 3b 回顧：第三軸、Spring Boot 審查包與快篩、累積 🟡 彙整、golden diffs 高風險案例與回測腳本都已完成並評測；ai-nexus 時光機回測 3 題（命中 1、分級不足 1、漏報 1），依 B2 補「entity 對映」規則後重跑命中。已合併（PR #17）。

階段 5 回顧：協調者以自動模式跑 M2-00f、M2-00g，整條流程走完（換手一次），兩棒都由 brief 指名自行開工，開 session 3 次都沒被拒；使用者必要介入每項約 3 次，達標。報告的 19 個改善點已修並合併（PR #16）。

下一步：瘦身 ai-nexus 的 plan.md（含 Gate 補「累積的不修 🟡」條文）→ 開始 M2 開發。

ai-nexus 端待使用者處理：`risk_high_paths` 的 `iam/**` 偏寬，依「寧寬勿漏」先不改，累積異議再調（M2-00d 的 S1 也因 `iam/**` 升為高風險）。M2-00d～M2-00g 都已合併進 `main`。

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

- [x] 設計定案（決定 3b-1～3b-6）：審查自己判斷要不要開第三軸；CodeMender 三條規則只套第三軸；審查包只給第三軸、能機器化的條目附 grep 快篩腳本；合成案例放 shan-skills、回測題目放專案端；累積 🟡 出彙整腳本、Gate 條文等瘦身 plan.md

- [x] 「執行期與安全」審查者，高風險時加開（`agents/shan-review-runtime.md`、`references/runtime-axis.md`；shan-code-review 自己判斷風險：計畫項目風險行、前一輪紀錄、`risk-check.sh`）
  - 參考 CodeMender（借鏡：DevFest 2026 筆記，2026-12-14）：只審 diff 加往外一層呼叫端，沒改到的既有問題標 `[LEGACY / UNTOUCHED]` 不擋合併；🔴 要附重現方式（一個測試或一段請求），附不出來就降級
- [x] Spring Boot 審查包（依版本載入、每條標明能否機器化）：`references/stacks/spring-boot.md` 與 24 條快篩規則、`scripts/stack-scan.mjs`（35 個測試）、config D 節「審查包」欄位
  - 標成能機器化的條目改用 grep、ArchUnit 或 Semgrep 腳本快篩，AI 只審跨檔案語意與狀態機（借鏡：DevFest 2026 筆記，2026-12-14）
- [x] golden diffs 加高風險案例：G8～G11、C2；`make-sandbox.sh` 支援 `pre/` 既有程式層；時光機回測腳本 `backtest.sh`（20 個測試，題目放專案端）。首次評測：第三軸必抓 4/4、重現附上 4/4、誤報 0、LEGACY 誤擋 0，但兩軸也全抓到、第三軸獨有 0——量增量要靠回測真實 bug
  - 出題方式改「時光機回測」（借鏡：DevFest 2026 筆記，2026-12-14）：從 ai-nexus git 歷史挑真實修過的 bug，切回修正前給審查者審；同題分提示難度（不提示／提示檔案／提示行數）；裁判分開判漏修、改過頭、改壞既有功能。一併解決「其他待處理」的 golden diffs 補較難案例
- [x] 累積的已裁決不修 🟡 彙整腳本（`scripts/review-yellow.mjs`，25 個測試；ai-nexus 草稿區試跑：95 份紀錄、🟡 11 則）
- [ ] ai-nexus Gate 補「累積的不修 🟡」檢查（專案端；條文等瘦身 plan.md 時一起寫）
- [x] ai-nexus 實跑：以時光機回測代替（M1 三題高風險修正：B1 命中且是第三軸獨有的 🔴、B2 三個面向都漏報、B3 分級不足；三題都由 `risk-check.sh` 自動開出第三軸；細節在 `ai-nexus/.scratch/backtest/`）
- [x] 依回測補第三軸：往外一層也看新寫入路徑用到的 entity 對映，審查包加 SB-JPA-5（`72d3a42`）；B2 重跑後第三軸找到該寫法並正確判為 LEGACY（當時經服務走不到，與修正 commit 的說明一致）
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase3b`，PR #17）

### 階段 4：技術顧問升級（可與 2、3 並行）

- [x] 去錨定（分兩段呼叫，SendMessage 續傳方案）、固定 `fable`、「列出／只記錄」分級、四類交回、委派範圍可擴大到協調層（決定 4-4～4-6）
- [x] 盲測校準做法：`scripts/advisor-blind-test.mjs`（抽題、隱藏答案、計分，16 個測試；ai-nexus 既有 93 則可抽），做法寫進 WORKFLOW.md（決定 4-7）
- [x] ai-nexus 實跑（M2-00e：計畫 `26603b2`、J 節改版 `786d8ce`、S1 `0fe4b4d`、審查修正 `58b5922`；5 則決策兩段呼叫皆成功，第 1 批 4 題約 6.7 分鐘；列出 2、只記錄 3；盲測 5 題只答 1 題；報告 `.scratch/m2-00e/phase4-validation.md`）
- [x] 依實跑報告修 skill（實作者筆記放專案外、🟡 的審查者推薦移到第二段、擴大涵蓋的交回判準、顧問回報寫模型 ID、等待時可做唯讀準備、Agent description 不分段；指令類完成標準在完整驗證前先跑、啟動中的驗證不中止；盲測問卷附出處與情境、去評語、去重複檔、`問題` 欄。未採用：config 更新稿改由 agent 代貼——屬實跑 brief 的安排，不是 skill 規則）
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase4`，PR #15）

### 階段 5：協調者

- [x] 設計定案（決定 5-1～5-4）：sub session 依 brief 自行開工、確定性狀態腳本與固定欄位回報、核准綁 SHA、spec 同步以票為準
- [x] 依討論紀錄改寫 `coordinate-spec.md`（定案版，操作步驟以 SKILL.md 為準）
- [x] `shan-coordinate`：前置批次（含 S0）、自動模式範圍、派工 brief、核對回報證據、停下條件分擋與不擋、推播、依風險的項目閘門、核准綁 SHA、每項目換手；開不出 session 時改提議卡
- [x] 狀態腳本 `scripts/coord-state.mjs`（33 個測試）：任務生命週期、固定欄位回報（done 必附 commit、印記、審查檔）、擋／不擋的裁決、`next` 確定性規則、`check-approval`、`state.md` 列待同步 spec 的票
- [x] `shan-implement`、`shan-acceptance` 開放模型依 brief 呼叫（description 限定明確輸入或 brief 指名）；自動模式本機 commit 不等點頭、收尾以腳本回報
- [x] 草稿區契約補 `coordinator/state.json`、`state.md` 與回報欄位；config K 節加「逾時或工具故障時的閘門」
- [x] 回歸 eval：sub session 依 brief 自行呼叫 shan-implement——`evals/cases.md` C26；M2-00f、M2-00g 實跑兩棒都由 brief 指名自行載入，使用者沒輸入斜線指令
  - 實測（M2-00c）：`disable-model-invocation` 讓 sub session 的 Skill 工具拒絕呼叫，harness 也明說不得以其他方式複製流程；brief 不可寫「讀 SKILL.md 照做」的備援。已依 5-1 拿掉旗標
- [x] 設計時納入（借鏡：DevFest 2026 筆記，2026-12-14）：
  - [x] 使用者核准綁 commit SHA，之後再推任何 commit 就作廢重審（`approve`、`check-approval`）
  - [ ] 依階段隔離權限：guard 依階段開關——延後（決定 5-3）
  - [x] 逾時或工具故障時閘門的處置寫進 config K 節（預設高風險擋下）
  - [x] 中斷或額度耗盡的審查、子代理報告不得當成「沒有問題」（協調者核對回報時把關）
  - [x] 少一層 LLM 轉述：回報走腳本的固定欄位，`state.md` 由腳本產生、只記狀態與決定
- [x] 設計時納入（借鏡：多 agent 協作架構圖，協調者與 Runtime 分層，2026-12-14）：狀態交給確定性腳本、閘門是正式狀態（擋／不擋）、跨 session 回報用固定欄位；暫不借的照舊不借
- [x] ai-nexus 實跑（M2-00f、M2-00g 自動模式：M2-00f `396cebf` done、M2-00g `e15ea13` done；換手 1 次、開 session 3 次 0 次被拒、白醒 9 次、推播 0 次；報告 `ai-nexus/.scratch/coordinator/phase5-validation.md`）
- [x] 依實跑報告修 19 個改善點：`verify-stamp.sh check` 以印記所在 repo 比對；`coord-state.mjs` 補 `done` 遠端比對、`decide`、`handoff`、分支與 worktree、回報欄位 `--allow`／`--listed`／`--findings`、`wait-push` 與 `stopped`、每個寫入印一行結果、狀態目錄 `coord/<範圍代號>/`（58 個測試）；`shan-coordinate` 換手一次與 brief 欄位、先裁決再核准、停下時推播、白醒只看不追問、不 `cd`；實作棒回報後請使用者到協調者回覆
- [x] 合併 shan-skills PR（`feat/workflow-v3-phase5`，PR #16）

### 全部完成之後

- [ ] 瘦身 ai-nexus 的 `docs/plan.md`（約 236KB；第 7 節進度紀錄占一半），搬成新的計畫項目格式
  - 使用者關切（2026-12-14）：plan.md 隨開發一路變大，到 M5～M7 時每個 session 的載入負擔；另外每個項目都改 plan.md，平行分支容易衝突（M2-00c 實跑時已碰到）
  - 可參考預編譯知識層的三層分法（借鏡：DevFest 2026 筆記，2026-12-14）：只增不改的原始紀錄、整理後的目前狀態、欄位規則；過時內容標 `superseded_by` 指向新版
  - 方向（待定案）：plan.md 只留規則、目前里程碑的項目索引；完成的里程碑封存成各自的檔；第 7 節進度紀錄改成只追加的獨立檔、不列入每棒必讀；目前位置改由協調者的 `state.md`（階段 5）承擔
- [ ] 開始 M2 開發

## 其他待處理（不擋主線）

- [x] 高風險條件統一以 config K 節為準：切棒、spec 審查分級、分流都引用 `docs/scratch-contract.md`「高風險類別怎麼查」，規模與影響範圍分開列（待實跑 C30）
- [ ] 流程政策改由專案 config 決定：①每棒審查輪數（已實作，待實跑 C27）②項目總審（已實作，預設不做；待實跑 C32、C33，跑 3～5 個多棒項目後，沒抓到單棒審查漏掉的問題就拿掉）③完整驗證時機（審查前／後），依序評估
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
