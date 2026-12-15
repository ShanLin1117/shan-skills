# AI 開發工作流檢討（討論紀錄）

> 狀態：**全部主題已定案（2026-12-12），含第 4h 節 Antigravity 的 code review 建議**。**接手請先看 [roadmap.md](./roadmap.md)（目標、checklist、目前位置），再讀第 9 節「交接」。**實作進度：階段 0 已完成並在 ai-nexus 實跑（M2-00a）；階段 1 已實作、尚未實跑；其餘階段未開始，見第 8 節。新流程全貌見第 7 節，實作藍圖見第 8 節。換 session 時，新 session 讀本檔即可接手，不必翻對話紀錄。
> 起始日期：2026-12-12。觸發點：ai-nexus（原 ai-steward）M1 里程碑收尾。
> 與 `docs/coordinate-spec.md` 的關係：本檔討論整體流程；定案後再回頭修改 coordinate-spec 與各 skill。

## 0. 討論前提

AI 開發速度已經超過人工逐一檢查的能力。人的工作要從「檢查產出」轉成三件事：

1. **定義正確**：什麼叫完成（驗收條件）。
2. **設計驗證機制**：讓「做錯」會被機器擋下。
3. **抽樣稽核並回饋**：漏網的問題變成新的機器檢查。

最大風險是 **AI 自己出題、自己改考卷**：同一個 agent 寫實作也寫測試，對需求的誤解會同時寫進兩邊。

## 1. 證據來源

| 來源 | 位置 |
|---|---|
| 舊對話紀錄（M0、M1 協調者與 sub session） | `ai-nexus/.scratch/old-sessions/D--nec-00-dev-projects-nec-ai-ai-steward/` |
| M1 審查模式盤點（63 份 review、P1～P18、Q1～Q5） | `ai-nexus/.scratch/m1-gate/review-patterns.md` |
| M1 Gate 調整建議 A1～A7 | `ai-nexus/.scratch/m1-gate/gate-adjustments.md` |
| M1 協調者交接檔 | `ai-nexus/.scratch/coordinator/handoff.md` |
| 知識庫 AI 筆記 | `D:\nec\知識庫\dev-knowledge-base\04_Knowledge\AI\` |

## 2. 觀察到的事實

### 2.1 M1（2026-11-20～12-11）

- 207 個 commit：「依審查修正」55 個（27%）、spec 同步 16 個、`docs(plan)` 26 個。
- 審查 63 份、90 輪，🔴 13、🟡 93。開 spec 的多任務項目輪數最多（M1-16 9 輪、M1-17 10 輪、M1-18 8 輪、M1-21 10 輪）。
- 使用者約 170 則訊息，絕大多數是傳話或點頭（開任務、請檢查、同意 commit、push、同步 design）；需要判斷的不到 20 則。
- 決策委派 108 則，使用者推翻 1 則。
- 協調者壓縮約 13 次；第一任到使用者主動提起才換手。
- 🟡 最大宗是重複實作（P1＋P2＋P12 共 27 則，約三成），違反的多半是「禁止重複造輪子」表已登記的列。
- 測試假綠 11 次，分兩類：漏測分支（驗收先行可解）、斷言太弱（驗收先行不能解，見第 4 節）。
- skill 缺陷：第 2 輪審查的指令範本寫 `<修正 commit>` 當定點，範圍變空，發生 12 次。仍在 `skills/shan-code-review/SKILL.md` 與 `skills/shan-implement/SKILL.md`。

### 2.2 M0（2026-10-28～11-20）

- **協調模式是使用者自己長出來的**：10/29 使用者主動提出「主 session 統整、sub session 全新 context、交接檔回報」，並決定不平行。skill 沒有支援這個模式，傳話因此全落在使用者身上，延續到整個 M1。
- **「勾完成」不等於「實跑過」**：M0-10（內網 GitLab CI）只做了 YAML 語法檢查就勾選完成，handoff 自己寫明未在 GitLab 實跑。直到 M0 收尾（11/20）使用者才發現專案沒有註冊 Runner；首次實跑又追加 3 個修正 commit（11/20～11/23）。等於 CI 這道關卡在大約三週內形同不存在。（shan-skills 之後新增了實跑驗證步驟 `1e76378`，但「未實跑仍可勾完成」這個漏洞是否已經堵住，要再確認。）
- **使用者想自己操作驗證**：10/29 問「每一步完成能不能啟動服務查看」，12/03（M1）又問「什麼時候才有頁面可以自己操作測試」。人最自然的驗證方式是「用用看」，流程沒有提供可以操作的成果。
- M0 多數項目只審 1 輪（M0-13 到第 3 輪），基礎建設類項目的審查負擔明顯比功能項目輕。

## 3. 流程草案（討論起點；定案版見第 7 節）

```
【里程碑開工前】一次性
 0. 驗證基礎建設 ── 分層驗證、worktree 隔離、共用測試骨架、CI 實跑過   ← 人：確認「怎樣算驗證過」

【每個 plan 項目】
 1. 分流與風險分級 ── 低／中／高，決定自主程度                         ← 人點頭
 2. 驗收先行 ────── 獨立 agent 依 spec 寫驗收測試                      ← 人審驗收條件清單
 3. 決策 ────────── 事實 agent 查；實作層顧問；需求／ADR 層人
 4. 實作 ────────── TDD，提交前機器自查
 5. 驗證 ────────── 分層跑，證據寫進 commit
 6. 獨立審查 ────── 只審機器擋不了、需要判斷的部分
 7. 項目閘門 ────── 驗收結果、需要看的決策、依風險抽查 diff           ← 人
【里程碑收尾】
 8. 里程碑 Gate ─── 實跑、故障注入、跨項目與文件一致性                ← 人驗收
 9. 漏網回饋 ────── 前面沒擋下的問題 → 改成新的機器檢查
```

人工介入點：每個項目 3 次（風險分級、驗收條件、項目閘門）＋每個里程碑 1 次；其餘只在停下條件時。

## 4. 主題 1：驗收先行（已定案，2026-12-12）

### 4.1 設計草案

1. **只寫在對外邊界**：HTTP 層（IT）與畫面層（E2E）。這層只依賴 URL、JSON、頁面，design 已定，不需要實作類別就能編譯。單元測試仍由實作者 TDD。
2. **獨立一棒**：`shan-plan` 切地圖時，第一棒是「驗收棒」，只讀 requirements、design 與測試共用元件，不讀正式程式碼。
3. **紅燈檢查**：實作前跑一次驗收測試，應該全紅。還沒實作就綠的（典型：拒絕類測試因為沒有端點而回 404）是假綠嫌疑，斷言要改成檢查拒絕原因（錯誤代碼），不能只看狀態碼。
4. **實作期間鎖住**：驗收測試檔在實作期間列為 `guard.yaml` 受保護路徑；實作者認為驗收有錯就開票，由顧問或使用者裁決，再由驗收方修改。
5. **人審清單不審程式**：使用者看「驗收條件清單」，每條對應 REQ 編號、測試方法與紅燈檢查結果。
6. **完成定義**：驗收全綠＋驗證通過。審查者的需求面工作改成核對驗收測試與 spec 是否一致。

### 4.2 成本與限制

- 每個項目多一棒。
- E2E 偶發失敗（M1 有十處以上）會卡住自動流程，畫面層驗收的穩定性要求要更高。
- design 變動時驗收測試要跟著改，要與 spec 同步流程綁在一起。
- 純重構、log 遮蔽、設定類項目沒有明顯的對外邊界，不適用。
- 斷言太弱這類假綠，驗收先行解不了，要靠紅燈檢查，或另外考慮 mutation testing。

### 4.3 決定

| # | 問題 | 決定 |
|---|---|---|
| 1-1 | 適用範圍 | 先限定「有開 spec 的項目」，跑過一個里程碑再看要不要擴大 |
| 1-2 | 實作期間用 hook 鎖住驗收測試 | 鎖；接受開票變多的代價 |
| 1-3 | 「人審驗收條件清單」在自動模式也固定保留為閘門 | 保留 |
| 1-4 | 驗收條件清單放哪（2026-12-14，階段 3 開工） | spec 目錄的 `acceptance.md`，與 `demo.md` 同目錄、進版控。清單編號 A1、A2…，每條對到 REQ 驗收條件與測試方法；tasks 每個任務加一行 `_Acceptance: A1, A3_` 回指（回應 2-8）。完成標準以指令或 grep 證明時：有 spec 的項目在清單寫「指令＋預期結果」一列；沒開 spec 的項目寫在計畫項目的完成標準（config A 節格式說明） |
| 1-5 | 驗收棒的形式（2026-12-14） | 新 skill `shan-acceptance`。讀取範圍（只讀 spec 與測試共用元件、不讀正式程式碼）、產出、閘門都與實作相反，放進 shan-implement 會互相滲漏 |
| 1-6 | 未實作的驗收測試（2026-12-14） | 紅燈檢查後，驗收棒在每個測試加一行停用標記（例 `@org.junit.jupiter.api.Disabled("acceptance-pending <slug> A3")`）再 commit，完整驗證才不會在中間幾棒失敗。實作棒只能刪掉自己任務的標記行：hook 檢查 Edit 內容，除了刪除含 `acceptance-pending` 的整行，一律拒絕。標記全部刪完＋完整驗證通過＝驗收全綠 |
| 1-7 | 鎖定與解鎖（2026-12-14） | `acceptance.md` 有一行 `鎖定：是` 與「鎖定檔案」清單；`guard.yaml` 的 `acceptance_manifests` 指出清單位置，hook 據此鎖住清單本身與列出的測試檔。驗收棒進行中寫 `鎖定：否（驗收棒進行中）`，收尾才改成 `是`。開票裁決「驗收要改」後，由使用者用編輯器把那一行改成 `鎖定：否（票 NN）`，驗收棒修訂完再改回 `是` |
| 1-8 | 驗收棒的審查（2026-12-14） | 地圖把驗收棒編為 S0，commit 後照一般棒跑 fork 的 shan-code-review 並寫 `review-S0.md`；需求面改看測試與 spec 是否一致、斷言強度、有沒有依賴正式程式碼 |
| 1-9 | 階段 3 的 ai-nexus 實跑標的（2026-12-14） | 第 0 步項目多半沒有對外邊界；把 F1（`long` 型別網址參數接受全形數字）開成第 0 步項目並開小 spec 實跑：有 HTTP 邊界、規模小、現況回 200 所以紅燈檢查有意義 |

下一個里程碑要觀察：測試假綠次數、驗收棒開票次數（驗收寫錯 vs 實作想改驗收）、紅燈檢查抓到幾個先綠的測試。

## 4b. 主題 2＋3：風險分級與項目閘門（已定案，2026-12-12）

兩題合併討論：風險等級直接決定項目閘門要看什麼。

### 4b.1 依據

M1 的 13 則 🔴 大多落在幾類：log 外洩（P7，4 則）、預期內錯誤變 500（P6，2 則）、取鎖與併發（P5）、安全邊界 fail-open（P13）、session 生命週期（P15）、遮蔽過寬（P8）、log 層級（P9）。重複實作、命名不一致這類 🟡 幾乎不出 🔴。

### 4b.2 提案：三級，看客觀條件，不看感覺

| | 高 | 中 | 低 |
|---|---|---|---|
| 觸發條件（寫在 config，可依專案調整） | 權限、認證、session、migration、交易與鎖、稽核、機密與個資、log 遮蔽規則、對外介面契約 | 一般功能 | 文件、介面文字、範本、設定值、有完整測試保護的重構 |
| 驗收先行 | 必走 | 有 spec 才走 | 不走 |
| 審查 | 第 1 輪＋第 2 輪必跑 | 第 1 輪；出 🔴 才跑第 2 輪 | 第 1 輪，或只跑機器檢查 |
| 委派決策 | 實作層照委派；涉及觸發條件本身的決策交回人 | 照委派 | 照委派 |
| 項目閘門給人看 | 證據摘要＋需要看的決策＋**觸發高風險的那幾個檔案的 diff** | 證據摘要＋需要看的決策 | 一行摘要，可整批放行 |

- **誰定**：協調者依 config 的觸發條件提案，人在項目開工時點頭（流程第 1 步）。
- **只升不降**：實作中 diff 碰到高風險路徑，由機器偵測自動升級；任何人都不能在途中降級。
- **低風險抽查**：里程碑 Gate 從低風險項目隨機抽幾個看 diff，確認分級沒有放水。

### 4b.3 決定

| # | 問題 | 決定 |
|---|---|---|
| 2-1 | 分幾級 | 三級 |
| 2-2 | 誰定 | 觸發條件寫在 config、協調者提案、人點頭；途中只升不降 |
| 2-3 | 高風險項目閘門 | 先讀觸發高風險的局部 diff；跨模型審查等驗收先行跑過一個里程碑再評估（避免兩個機制同時上，分不清哪個有效） |
| 2-4 | 計畫項目格式（2026-12-14） | 階段 2 只定風險等級：寫在**計畫項目**上（有沒有 spec 都適用；config A 節指明計畫檔），spec 不重複寫。驗收條件清單的位置留到階段 3 設計驗收棒時再定。ai-nexus plan.md 的實際搬遷仍留到全部階段完成後 |
| 2-5 | config 格式版本（2026-12-14） | 維持 `v2`；A 節「計畫檔」、J 節（決策委派）、K 節（風險分級）都是選填，缺了用預設值：委派關、風險不分級時一律當「中」 |
| 2-6 | 風險觸發條件的寫法（2026-12-14） | config K 節寫類別與說明（協調者提案分級用）；可機器偵測的類別在 `.shan/guard.yaml` 的 `risk_high_paths` 列路徑 glob，與 K 節一致（照受保護路徑的模式） |
| 2-7 | 階段 2 就接上風險等級的消費者（2026-12-14） | `shan-implement` 依項目風險決定第 2 輪（高必跑、中出 🔴 才跑、低不跑），勾選前以 `scripts/risk-check.sh --staged <本棒起點>` 比對本棒已 commit 加已 stage 的改動與 `risk_high_paths`（M2-00c 實跑後由預設分支改為本棒起點，避免疊在未合併分支時誤升級），碰到就升為高並記在計畫項目上，與勾選同一個 commit（只升不降） |
| 2-8 | tasks 回指驗收測試（2026-12-14） | 延到階段 3，與驗收條件清單位置一起定；階段 2 的 tasks 只寫做什麼與完成標準（REQ 回指） |

## 4c. 主題 D：決策顧問擴大為「技術顧問」（已定案，2026-12-12）

使用者的想法：工作中遇到需要人工介入的點，先問一個技術顧問 agent，由它代答，讓工作自動往下進行。

### 4c.1 現況與數據（M1-18～M1-21 試行 `shan-decision-advisor`）

- 委派 108 則，使用者推翻 1 則。
- **但顧問推翻實作者傾向只有 2 則**（都在 M1-21），其餘幾乎都同意實作者。顧問拿到的兩案與傾向都是實作者寫的，有被錨定的風險；「使用者推翻 1 則」只代表沒發現問題，不代表顧問有加值。
- M1 使用者約 170 則訊息中，真正的決策不到 20 則，其餘是傳話。顧問擴大最多只能減少這不到 20 則；傳話要靠協調者自動化（主題 A）。

### 4c.2 提案

**四類永遠回到人，不交給顧問：**

1. **定義正確的**：需求、ADR、已核可的 design 決策、驗收條件清單、風險分級點頭。交給顧問等於把「自己出題自己改考卷」往上搬一層。
2. **不可逆或對外的**：push、MR、刪檔、機密、外部服務。
3. **改變規則的**：放寬護欄、刪測試、修改顧問自己的委派範圍（J 節）。
4. **只有人知道的事實**：例如某個 commit 是不是使用者自己改的、`.env` 放在哪裡。

**其他判斷類決策都可以交給顧問**，範圍從實作層擴大到協調者層：分流（要不要開 spec）、審查 🟡、驗證失敗的處理方式、停下條件中屬於判斷的部分。

**去錨定：**

- 顧問先只看問題與相關檔案，自己形成判斷，再看實作者的兩案與傾向；兩者不同時要說明理由。
- 顧問固定用最強的模型（目前 `inherit`）。呼叫次數少、槓桿大，值得用好模型。

**交回人的事項怎麼送：**

- 會擋住工作的，立即推播通知。
- 不擋工作的，累積到項目閘門一次看。

**品質校準（盲測）：** 每個里程碑抽約 5 則已委派的決策，使用者在**不看顧問答案**的情況下自己回答，再比對。比「推翻率」更能看出顧問是否可靠。

### 4c.3 決定

| # | 問題 | 決定 |
|---|---|---|
| 4-1 | 委派範圍 | 四類永遠回人，其餘判斷類（含協調者層）都交給顧問 |
| 4-2 | 顧問的獨立性 | 去錨定（先獨立判斷再看兩案）＋固定最強模型 |
| 4-3 | 交回事項與校準 | 阻擋性事項立即推播、其餘批次到項目閘門；每里程碑盲測約 5 則 |
| 4-4 | 去錨定的做法（2026-12-14，使用者） | 分兩段呼叫：第一段只給問題、相關檔案與限制，顧問先寫獨立判斷；呼叫端再以 SendMessage 續傳兩案與傾向，顧問比對後給最終判定。「獨立判斷與實作者傾向不同」的次數記進 `auto-decisions.md` |
| 4-5 | 顧問模型（2026-12-14，使用者） | agent 定義固定 `model: fable`，不跟呼叫端 session 走 |
| 4-6 | 「列出／只記錄」分級（2026-12-14，使用者） | 依影響分級：改變對外行為、動到跨模組結構或共用元件、顧問與實作者傾向不同、顧問自評依據薄弱 → 列出（commit 閘門逐則列）；其餘只記錄，閘門只報則數 |
| 4-7 | 盲測校準的做法（2026-12-14，使用者） | shan-skills 提供腳本：從 `auto-decisions.md` 抽題產生不含答案的問卷，使用者作答後產生一致率；做法寫進 WORKFLOW.md，專案的里程碑 Gate 引用 |

## 4d. 主題 A＋F：協調者自動化與換手（已定案，2026-12-12）

### 4d.1 M1 的傳話長什麼樣

協調者端的使用者訊息 142 則（一則可能同時屬於多類）：開工 56、push 35、「完成，請檢查」19、commit 點頭 15、同步 spec 或 design 7。sub session 端每棒的 commit 點頭另計，未列入。

這些都不是決策，而是缺少機制：

| 傳話 | 原因 | 解法 |
|---|---|---|
| 開工 | 協調者等使用者下指令才派下一個任務 | 自動模式：檢查通過就派下一個 |
| 完成，請檢查 | 協調者不知道 sub session 已完成 | sub session 寫回報檔，結束時由 app 通知協調者 |
| commit 點頭 | 每棒都要人點頭 | 本機 commit 自動，人在項目閘門把關 |
| push | 每個任務 push 一次 | 改為項目閘門通過後由人一次 push |
| 同步 spec | 由人想起來提醒 | 列為流程固定步驟（主題 E 再細談） |

### 4d.2 提案

1. **本機 commit 自動**：sub session 驗證、審查通過就 commit，不停下來等點頭。不 amend，修正一律是新 commit。人的把關移到項目閘門；不滿意就開修正任務。
2. **push 只有人做**：`guard.yaml` 新增 `deny_push`，由 hook 擋下 agent 的 push。人在項目閘門通過後一次 push。
3. **自動模式要指定範圍**：例如 `auto M2-01..M2-05`，不接受「做到完」。範圍內遇到停下條件（第 4c 節四類、驗證連續失敗等）才找人，否則一路做到範圍結束。
4. **sub session 自行開工**：協調者以 `start_session` 開 sub session，brief 指名 `shan-implement`，sub session 不必等人輸入斜線指令。需要實測可行性，並加一則回歸 eval。
5. **協調者每完成一個 plan 項目就換手**：寫好 `coordinator/state.md`（範圍、目前位置、待決事項），開新的協調 session 接手。協調者只讀回報檔與 `git`，不讀 sub session 的對話。

### 4d.3 決定

| # | 問題 | 決定 |
|---|---|---|
| A-1 | commit 與 push | 本機 commit 自動；push 由 hook 擋下只由人做，在項目閘門一次 push |
| A-2 | 自動模式的範圍 | 必須指定範圍，只在停下條件或範圍結束時找人 |
| A-3 | 協調者換手 | 每完成一個 plan 項目就換手 |
| 5-1 | sub session 自行開工（2026-12-14，使用者） | `shan-implement`、`shan-acceptance` 拿掉 `disable-model-invocation`，description 限定「使用者明確輸入或開工 brief 明文指名」才用；加回歸 eval |
| 5-2 | 狀態與回報（2026-12-14，使用者） | 確定性狀態腳本記任務生命週期與回報：JSON 為準、自動產生 `state.md` 給人看；sub session 以腳本寫固定欄位的回報；協調者只讀腳本輸出，換手時新協調者讀狀態接上 |
| 5-3 | 權限隔離（2026-12-14，使用者） | push 照舊由 `deny_push` 擋、只由人做；項目閘門的核准記下 commit SHA，之後多出任何 commit 就作廢重審。guard 依階段開關權限延後 |
| 5-4 | spec 同步與 E-2（2026-12-14，使用者） | 以票為準、不另開 `pending-sync.md`：待同步的就是寫了「spec 修訂文字」、還沒 resolved 的票；協調者的狀態列出待同步張數 |

結果：一個項目找人 3 次（風險分級、驗收條件清單、項目閘門含 push）。

## 4e. 主題 B＋C：驗證機制（已定案，2026-12-12）

前面的決定都建立在「驗證可信」上：本機 commit 自動、人只看證據摘要。驗證不可信，前面全部不成立。

### 4e.1 現況（ai-nexus）

- 專案指引的「禁止重複造輪子」表約 50 列，全靠 agent 讀 prose 記住；ArchUnit 規則約 26 條；靜態分析只有 SpotBugs＋FindSecBugs；沒有重複程式碼偵測（CPD）、沒有 mutation testing。
- 審查抓到的大宗（重複實作 27 則、規則漂移到 controller 7 次、時間來源不一致 3 次）多數可以寫成機器檢查。
- 流程類問題也反覆出現：用 sed／Python 改原始碼 6 次、commit 漏 `Refs:` 2 次，這些 hook 擋得下。
- M1 Gate 的漏網回饋（GT-10）產出 7 條新護欄，全部寫成專案指引的 prose（例如「寫 helper 前先 Grep」「改檔不用腳本」）；「全域 hook 檢查 `Refs:`」「shan-code-review 第 2 輪定點範本」列為後續未處理。回饋迴路有在轉，但出口是 prose，所以規範只會越來越長。
- verify 證據與 commit 對不上 5 次（verify 早於 commit、背景重複啟動、電腦睡眠讓驗證作廢）。
- M0-10 的 CI 只做 YAML 語法檢查就勾完成，約三週沒有真的跑過。

### 4e.2 提案

**B. 漏網回饋：把「審查才抓到」變成「機器擋下」**

1. 里程碑 Gate 的審查模式盤點（第 9 步），沿用 ai-nexus plan.md 0.6 節已定的門檻：同一模式 2 次以上（M1 Gate 調整時決定維持 2 次，未採 3 次）。
2. 每個入選模式都先問「能不能寫成機器檢查」，依序：ArchUnit／原始碼掃描測試 → 靜態分析規則（含 CPD）→ hook → 只能留在 prose。
3. 能寫成檢查的，開成**下個里程碑第 0 步（驗證基礎建設）的工作項目**；檢查上線後，從專案指引刪掉對應的那一列，讓 prose 越來越短。
4. 留在 prose 的條目改寫成「觸發條件／檢查什麼／事故出處」格式，實作者依 diff 只讀命中的條目。

**C. 驗證印記：證明「這份程式碼」真的驗證過**

1. 驗證腳本通過後寫一個印記檔，記錄 `git write-tree` 的 tree hash、指令、時間與結果。
2. 協調者完成檢查時比對：commit 的 tree hash＝印記的 tree hash，才算驗證過。不用比對時間，背景重跑、睡眠、驗證後又改檔都會自動作廢。
3. 「沒在目標環境跑過」不能勾完成，只能標「未驗證」並開待辦（M0-10 的教訓）。
4. 驗證分層：秒級（編譯、單元、ArchUnit）每次改完跑；分鐘級（IT）commit 前跑並產生印記；E2E 與越權矩陣在項目閘門或高風險項目跑；Gate 層級（實跑、故障注入）在里程碑。

**並行的前提**：worktree 的驗證隔離（各自的 compose 專案名稱與 port）與驗證印記都上線後，才放寬到最多兩條線。

### 4e.3 決定

| # | 問題 | 決定 |
|---|---|---|
| B-1 | 漏網回饋的出口 | 入選模式優先寫成機器檢查，排進下個里程碑第 0 步；上線後刪掉 prose 對應列 |
| C-1 | 驗證印記 | 綁 tree hash；沒印記不算完成；沒在目標環境實跑過不能勾完成 |
| C-2 | 並行的前提 | 驗證隔離＋印記上線後，最多兩條線 |

## 4f. 主題 E：spec 同步與審查迴圈（已定案，2026-12-12）

### 4f.1 M1 的 16 個同步 commit 在同步什麼

大多數是把 design 文字改成實作後的寫法：命名、Map 的鍵、對話框路由、頁面上的呈現方式。只有少數是真的決策（例如取鎖順序、依裁決修改的驗證邏輯）。

**根因在 design 寫得太細**：design 寫到內部命名與寫法，實作一調整就要同步。同步的量是 design 的粒度決定的，不是同步流程決定的。

審查修正 55 個 commit 的部分，前面的決定（驗收先行、機器檢查、提交前自查、依風險決定輪數）已經從源頭處理，這裡不另外加機制。

### 4f.2 提案

1. **design 只寫決策與對外契約**：URL、資料表、錯誤代碼、權限、交易與鎖順序這類要人看、會影響別人的東西才寫；內部類別配置、命名、Map 鍵這類實作細節不寫。改 `shan-to-spec` 的格式契約與 `shan-spec-qa` 的檢查。
2. **剩下的同步在項目結束時一次做**：項目閘門前派一個同步 session 批次處理。過程中的偏離記在 `<slug>/pending-sync.md`，後續任務的 brief 必讀這份，避免照著過時的 design 寫。
3. **審查迴圈維持現狀的兩條規則**：
   - 第 2 輪仍用乾淨 context。Claude Code 團隊主張延續脈絡，但 shan-skills 的審查紀錄檔已經帶著上一輪的結論，乾淨 context 讀紀錄檔即可；M1 第 2 輪的問題不是 context，而是範本把定點寫錯（12 次範圍為空），修範本就好。
   - 審查者只回報、不動手。審查者一修改就變成作者，需要再審一次；這也違反「出題與答題分開」的原則。

### 4f.3 E-1 修正版：design 分三層（回應「細節放哪裡、會不會影響品質」）

ai-nexus 7 份 design 共約 1,650 行，寫到 public record 的欄位、package-private 建構子、方法簽章、例外訊息字串，幾乎是用文字先寫一遍程式。實作前寫的內部細節是猜測，看到程式碼後常要改，於是產生同步；300 行的 design 人也很難真的審。

細節**不搬到 tasks**，而是**留給程式碼**：由實作時決定，需要取捨的經技術顧問，記在 `auto-decisions.md`。tasks 只寫做什麼與完成標準（REQ 回指、對應的驗收測試）。

| 層 | 寫不寫 | 內容 | 理由 |
|---|---|---|---|
| 1 | 必寫（給人看） | D 編號的決策與理由；對外契約：URL、資料表與 migration、錯誤代碼、權限、稽核事件；正確性關鍵機制：交易邊界、鎖順序、安全邊界 | 改了會影響別人或正確性，需要人裁決 |
| 2 | 必寫（讓 AI 之間對齊） | 跨任務共用元件的名稱與一句話職責（不寫簽章）；要沿用的既有元件；模組或 package 歸屬 | 防止各任務各寫一份（M1 重複實作占 🟡 三成）、防止架構漂移 |
| 3 | 不寫 | 單一任務內部的類別結構、方法簽章、建構子、私有方法拆分、Map 鍵、log 字串、頁面細部呈現 | 實作時才知道最好的寫法；寫了就要同步 |

內部品質改由這些機制守住：驗收測試（行為）、機器檢查（結構、重複）、技術顧問（實作取捨並留紀錄）、規範面審查。原本 design 的「測試策略」段，大部分會變成驗收先行的驗收條件清單。

下個里程碑觀察：design 行數、同步 commit 數、實作層委派決策數、重複實作與命名不一致的 🟡 數；若後兩者明顯上升，再把對應內容放回第 2 層。

### 4f.4 決定

| # | 問題 | 決定 |
|---|---|---|
| E-1 | design 的粒度 | 分三層（第 4f.3 節）：決策與對外契約、跨任務對齊必寫；單一任務內部細節不寫 |
| E-2 | 同步時機 | 項目結束時一次做；期間偏離記在 `pending-sync.md`，後續任務必讀 |
| R-1 | 審查迴圈 | 第 2 輪維持乾淨 context（修好範本、帶上一輪紀錄）；審查者只回報不動手 |

## 4g. 主題 G＋前置提問：可操作成果與自動模式的節奏（已定案，2026-12-12）

### 4g.1 問題

- **可操作成果**：M0（10/29）與 M1（12/03）各問過一次「什麼時候能自己啟動服務操作」。M1 是在使用者問過之後才插入「走通骨架」（M1-12b）。
- **前置提問的衝突**：`coordinate-spec` 第 5 節要求「範圍內需要使用者決定的事一次問完」，但 grill 的原則是「同一輪不放互相依賴的問題」。
- **新的節奏問題**：已定案「驗收條件清單是固定的人工閘門」（1-3）與「自動模式跑一個範圍」（A-2）。若每個項目都停下來等驗收清單，自動模式會在每個項目開頭中斷。

### 4g.2 提案

1. **前置批次**：自動模式開跑前，把範圍內所有項目的人工閘門前段集中處理：需求疑義、spec 核可、風險分級、驗收條件清單。**一次收集、依相依分輪問**：不互相依賴的同一輪問完，有依賴的等前一輪定了再問。開跑後只剩停下條件（第 4c 節四類）會找人。
2. **項目閘門依風險決定擋不擋**：高風險項目的閘門擋住後續項目；中、低風險的不擋，後續項目照常進行，使用者事後批次看，不滿意就開修正任務。push 仍在閘門由人做。
3. **可操作成果**：
   - 每個項目附一份 `demo.md`，由驗收條件清單衍生（同一個來源，不多開 session）：一行啟動指令、測試帳號、3～5 個操作步驟與預期畫面。項目閘門附上，使用者想看就照著操作，不強制。
   - 每個里程碑第 0 步之後的第 1 個功能項目，是走得通的薄垂直切片，讓使用者盡早有東西可以操作。

### 4g.3 決定

| # | 問題 | 決定 |
|---|---|---|
| P-1 | 前置提問 | 自動模式開跑前批次處理範圍內所有項目的 spec 核可、風險分級、驗收清單；一次收集、依相依分輪問 |
| P-2 | 項目閘門擋不擋 | 高風險擋住後續；中、低風險不擋、事後批次看 |
| G-1 | 可操作成果 | 每個項目附 `demo.md`（由驗收條件衍生）；每個里程碑第 1 個功能項目是薄垂直切片 |

## 4h. 補充：Antigravity 的 code review 建議（已定案，2026-12-12）

來源：Antigravity 對話「Spring Boot Code Review 建議」（2026-12-12），只討論、未改檔。以下是逐條查證後的對照；Antigravity 提到的版本細節屬它的摘要，未經查證。

### 4h.1 與已定案方向一致（不需另外決定）

- **程式變差分三種尺度**（單次 diff／工具底線／跨棒腐化）：對應主題 B（機器檢查）與里程碑 Gate。
- **「審查發現 → 規則晉升 → 工具下沉」＋定期修剪**：就是 B-1。
- **把靜態分析輸出交給審查者**：併入驗證分層（第 4e 節），印記附上 SpotBugs／ArchUnit 摘要即可。

### 4h.2 查證成立、屬於審查本身的缺陷（Claude Code 版與 Antigravity 版都有）

| # | 缺陷 | 查證 |
|---|---|---|
| a | 兩軸檢查清單都規定「全文 600 字以內」，問題多時會壓縮行號、失敗情境，甚至少報 | `references/standards-axis.md:97`、`references/intent-axis.md:82` |
| b | 規範面第 8 條要判「超出 spec 範圍的新抽象」，但規範面拿不到 spec，也被告知不要猜 | `standards-axis.md:43`、`agents/shan-review-standards.md:23` |
| c | 需求面要求用 Grep 查被改函式的呼叫端，規範面沒有；同類別自呼叫讓 `@Transactional` 失效、設定檔漏配、migration 漏索引，只看 diff 看不出來 | `intent-axis.md:5` 有、`standards-axis.md` 無 |

### 4h.3 新點子

| # | 點子 | 評估 |
|---|---|---|
| d | **條件第三軸「執行期與安全」**：命中高風險訊號（migration、`@Transactional`、Security、併發）時加開第三個審查者 | M1 的 🔴 正好集中在 log 外洩、預期內錯誤變 500、鎖與併發、安全邊界、session，和這一軸的範圍吻合。觸發條件直接沿用 2-2 的風險觸發條件，不另定一套 |
| e | **Spring Boot 審查包**：可插拔的技術棧檢查清單（交易與 AOP、JPA、併發、API 與安全、外部呼叫韌性、測試反模式） | 跨專案可重用，不違反「skill 零專案知識」。但要注意兩點：①要依實際版本載入，ai-nexus 是 Spring Boot 4（`spring-boot-starter-webmvc`）＋Java 25，Antigravity 舉的「JDK 21～23 virtual thread pinning」就不適用；②每條標明「能否寫成機器檢查」，能的就交給 ArchUnit，符合 B-1，避免審查包變成另一份越來越長的 prose |
| f | **審查命中率評測（golden diffs）**：5～8 個故意埋雷的合成 diff，加 1～2 個乾淨 diff 測誤報；改審查包、改 prompt、換模型時跑一次 | 目前 `evals/cases.md` 只測流程機制，沒測審查強不強。和技術顧問的盲測同一個精神 |
| g | **跨棒整合審查**：合併前看整支分支的重複抽象、一致性、累積的「已裁決不修 🟡」、migration 整體、殘留程式 | 大部分已在 ai-nexus Gate（文件一致性、清理盤點、審查紀錄盤點）。**「累積的不修 🟡 是否疊成結構債」目前沒有人看**，值得補進 Gate |

### 4h.4 決定

| # | 問題 | 決定 |
|---|---|---|
| R-2 | 審查的三個缺陷 | 字數上限改成密度規則（🔴 不得因字數省略）；規範面讀 `findings.md`，範圍問題交給需求面；規範面也要查呼叫端與對應設定檔、migration。排進階段 0 |
| R-3 | 第三軸與審查包 | 高風險項目加開第三軸「執行期與安全」，觸發條件沿用風險分級；做 Spring Boot 審查包（依版本載入、每條標明能否機器化）給這一軸使用 |
| R-4 | 評測與 Gate | 新增 golden diffs 評測；Gate 補「累積的不修 🟡」檢查 |
| 3b-1 | 第三軸的觸發（2026-12-15，使用者） | 審查自己判，不靠呼叫端參數：讀計畫項目的風險行與上一輪 `review-S<X>.md` 的風險行，再對審查範圍跑 `risk-check.sh`，任一為高就加開。自動輪與手動輪行為一致 |
| 3b-2 | CodeMender 三條規則（2026-12-15，使用者） | 只套第三軸：只審 diff 加往外一層呼叫端；沒改到的既有問題標 `[LEGACY / UNTOUCHED]`、不擋合併；🔴 要附重現方式，附不出來降為 🟡。用 golden diffs 看效果後再決定要不要擴大到兩軸 |
| 3b-3 | 審查包的機器化（2026-12-15，使用者） | 條目附 grep 快篩規則，shan-skills 出腳本只對 diff 新增的行快篩，命中交給第三軸當候選；ArchUnit／Semgrep 標為「建議晉升到專案」，不在本階段做 |
| 3b-4 | 審查包由誰讀（2026-12-15，使用者） | 只給第三軸；兩軸清單不變，既有評測基準不必重跑 |
| 3b-5 | golden diffs 高風險案例（2026-12-15，使用者） | 合成的高風險案例放 shan-skills；時光機回測的做法與腳本放 shan-skills，回測題目清單放專案端（ai-nexus），不進公開 repo |
| 3b-6 | 累積的不修 🟡（2026-12-15，使用者） | shan-skills 出彙整腳本，從各棒 `review-S<X>.md` 收集「已裁決不修」；專案 Gate 條文等瘦身 plan.md 時一起寫 |

Antigravity 版等 Claude Code 版改完、在 ai-nexus 跑過一次後再移植。

## 5. 主題清單（全部已定案）

| # | 主題 | 去處 |
|---|---|---|
| A | 使用者從傳話員改成只守閘門 | 第 4d 節 |
| B | 審查才抓到的問題，改由機器提早擋下 | 第 4e 節 |
| C | 驗證要可信又快；「勾完成」必須附實跑證據 | 第 4e 節 |
| D | 決策委派放寬與分級 | 第 4c 節 |
| E | 實作、審查修正、spec 同步三拍子太重 | 第 4f 節 |
| F | 協調者 context 管理與換手 | 第 4d 節 |
| G | 提供可以操作的成果給人驗證 | 第 4g 節 |

| 衝突點 | 結論 |
|---|---|
| 本機 commit 是否自動 | 自動，push 只由人（A-1） |
| 第 2 輪乾淨視窗還是延續脈絡 | 乾淨視窗，修好範本（R-1） |
| 審查者可否直接修 | 不可，只回報（R-1） |
| 並行的放寬前提 | 驗證隔離＋印記上線後最多兩條線（C-2） |
| 一次問完 vs 分輪問 | 一次收集、依相依分輪問（P-1） |

## 6. 決策紀錄

| 日期 | 主題 | 決定 | 理由 |
|---|---|---|---|
| 2026-12-12 | 討論方式 | 在同一個 session 討論，每個主題的結論寫進本檔；大量讀檔的研究才另派 subagent | 主題彼此牽動，拆開會失去共同脈絡 |
| 2026-12-12 | 驗收先行 | 採第 4 節設計；限有 spec 的項目、實作期間 hook 鎖住、驗收條件清單固定為人工閘門 | 解決「自己出題自己改考卷」；開 spec 的項目審查輪數最多 |
| 2026-12-12 | 風險分級與項目閘門 | 採第 4b 節設計：三級、config 定觸發條件、只升不降、高風險讀局部 diff | 🔴 集中在少數類別，人力投在那裡 |
| 2026-12-12 | 技術顧問 | 採第 4c 節設計：四類永遠回人、去錨定、最強模型、推播與批次、盲測校準 | 試行 108:1 支持擴大；但顧問幾乎都附和實作者，需去錨定與盲測 |
| 2026-12-12 | 協調者自動化 | 採第 4d 節設計：本機 commit 自動、push 只由人、自動模式指定範圍、每項目換手 | M1 協調者端 142 則訊息多為傳話，不是決策 |
| 2026-12-12 | 驗證機制 | 採第 4e 節設計：漏網回饋改寫成機器檢查、tree hash 驗證印記、並行以驗證隔離為前提 | 前面所有自動化都建立在驗證可信上；M1 回饋出口是 prose，規範只會變長 |
| 2026-12-12 | spec 同步與審查迴圈 | 採第 4f 節：design 分三層、同步在項目結束時一次做、審查迴圈維持現狀並修範本 | 同步量由 design 粒度決定；第 2 輪的問題在範本而非 context |
| 2026-12-12 | 自動模式節奏與可操作成果 | 採第 4g 節：前置批次、閘門依風險擋或不擋、`demo.md`、薄垂直切片優先 | 驗收閘門與自動模式的衝突；使用者兩次想自己操作 |
| 2026-12-12 | 審查強化（Antigravity 建議） | 採第 4h 節：修三個審查缺陷、高風險加第三軸與 Spring Boot 審查包、golden diffs 評測、Gate 補累積 🟡 | 三個缺陷查證成立；M1 的 🔴 集中在第三軸的範圍；目前沒有測審查強度 |
| 2026-12-12 | 實跑標的與排程 | 每階段的 ai-nexus 實跑用 M2 第 0 步項目；整體順序為工作流階段 1～5 → 瘦身 plan.md → M2 開發 | 使用者要先把流程做完再開發；第 0 步本來就排在功能開發之前 |
| 2026-12-14 | 計畫項目格式 | 採 2-4：階段 2 只定風險等級，寫在計畫項目上；驗收條件清單位置留到階段 3 | 三級分級適用所有項目，不少低風險項目不開 spec；驗收清單的形狀要等驗收棒設計才清楚 |
| 2026-12-14 | 驗收先行的實作細節 | 採 1-4～1-9：清單放 spec 目錄 `acceptance.md`、新 skill `shan-acceptance`、停用標記＋只准刪標記、清單一行狀態控制鎖定、驗收棒編為 S0 並審查、實跑標的為 F1 | 中間棒次的驗證要能過、鎖定要只有人解得開、出題本身也要乾淨 context 把關 |
| 2026-12-14 | 技術顧問的實作細節 | 採 4-4～4-7：分兩段呼叫去錨定、固定 `fable`、依影響分「列出／只記錄」、盲測做成腳本 | 一次給齊兩案與傾向會錨定；決策數變多後使用者讀不完，要把注意力留給有影響的 |
| 2026-12-14 | 協調者的實作細節 | 採 5-1～5-4：sub session 依 brief 自行開工、確定性狀態腳本與固定欄位回報、核准綁 SHA、spec 同步以票為準 | M1 協調者的狀態全壓在 LLM 上而壓縮 13 次；每棒手動輸入指令讓自動模式名不副實 |

## 7. 新流程全貌（定案版）

```
【里程碑開工前】
 0. 驗證基礎建設 ── 分層驗證、tree hash 印記、worktree 隔離、CI 實跑過；
                     上個里程碑漏網回饋寫成的機器檢查在這裡上線               ← 人確認
    規劃時：第 0 步之後的第 1 個功能項目是薄垂直切片

【前置批次】自動模式開跑前，範圍內所有項目一次處理（一次收集、依相依分輪問）
 1. 分流 ────────── 要不要開 spec（技術顧問）
 2. spec ─────────── design 三層 → spec-qa                                    ← 人核可
 3. 風險分級 ────── 協調者依 config 觸發條件提案                             ← 人點頭
 4. 驗收棒 ──────── 有 spec 的項目：驗收測試＋紅燈檢查＋驗收條件清單＋demo.md ← 人審清單

【自動模式】每個項目、每個任務一個全新 sub session
 5. 實作 ────────── TDD；驗收測試被 hook 鎖住；決策走技術顧問；偏離記 pending-sync.md
 6. 驗證 ────────── 分層；IT 層產生 tree hash 印記 → 本機 commit 自動
 7. 審查 ────────── 規範面 ∥ 需求面（高風險加第三軸：執行期與安全）；輪數依風險
 8. spec 同步 ───── 項目結束時一次
 9. 項目閘門 ────── 高風險擋住後續；中、低風險事後批次看；push 只由人       ← 人
10. 協調者換手 ──── 寫 state.md，開新的協調 session

【里程碑收尾】
11. Gate ────────── 實跑、故障注入、跨項目與文件一致性、低風險抽查、
                     技術顧問盲測約 5 則                                      ← 人驗收
12. 漏網回饋 ────── 同一模式 2 次以上 → 優先寫成機器檢查，排進下個里程碑第 0 步
```

**人在哪裡**：前置批次（spec 核可、風險分級、驗收清單）、高風險項目閘門、批次閘門與 push、第 4c 節四類停下條件、里程碑 Gate。其餘由協調者、技術顧問與機器檢查推進。

## 8. 實作藍圖

依相依關係排序。每個階段完成後在 ai-nexus 實際跑一次再進下一階段。**實跑標的用 M2 第 0 步的驗證基礎建設項目**（例如 M2-00a），不用 M2 的功能項目：使用者的排程是先完成全部階段、再瘦身 ai-nexus 的 plan.md，之後才開始 M2 開發（2026-12-12 決定）。

### 階段 0：小修正與收尾（彼此獨立，風險低）——已完成（2026-12-12）

分支 `feat/workflow-v3-phase0`：決策委派試行 `230ead8`、討論紀錄 `3eb891e`、第 2 輪定點 `31c2b4e`、`deny_push` 與 PowerShell 護欄 `dddb586`、golden diffs 與基準 `4c5eded`、審查清單三個缺陷 `7af5a05`、修正後評測 `6d10045`。

**ai-nexus 實跑：已做（2026-12-12，M2-00a「web 層不讀設定、不解析 ID」的 ArchUnit 規則）。** 驗收報告在 ai-nexus 的 `.scratch/m2-00a/phase0-validation.md`。

- 通過：`deny_push`（Bash、PowerShell 都擋下）、fork 內彙整、決策委派（3 則，顧問提出 4 個實作者沒想到的點）、規範面的 diff 外查證（呼叫端、殘留引用、同型寫法）
- 未驗到：第 2 輪定點（第 1 輪沒有 🔴，依規則不跑）、密度規則在大量 🔴 時的表現、design 明文規定被誤報（該項目沒有 design）
- 「漏網回饋 → 機器檢查 → 刪 prose」第一次完整跑通：M1 的 P3 模式變成兩條 ArchUnit 規則，附違規樣本證明會擋，專案指引刪掉對應的兩句
- 實跑提出的 skill 改善已修：config 缺實跑驗證欄的提示（`b592cf0`）、驗證結果的傳遞格式（`61adb84`）、規範面讀已定的決定並不判範圍（`2c78205`）、開分支時機（`5587b7b`）

執行中發現、待後續處理：

1. ~~**規範面要不要讀 design**~~：已處理（`2c78205`）。規範面讀 design、`auto-decisions.md` 與 `findings.md`，照明文決定做的寫法不報 🔴／🟡，對決定本身的疑慮另列；讀得到 spec 也不判範圍。
2. **`run_in_background: false` 只在 fork 內有效**（`results.md` 基準一節的觀察 5；已實測，2026-12-12）：主 session 的 Agent 工具沒有這個參數，一律背景執行、完成時通知；fork 內派出的 agent 會前景等待。以 `shan-code-review` 審本分支最後一個 commit 實跑：兩個審查 agent 約 76 秒、90 秒後才回，彙整在 fork 內完成，C12 仍成立（記錄見 `evals/cases.md`）。不是 fork 的 `shan-spec-qa` 改成不依賴這個參數的寫法：派出審查者後，結果回來之前不得寫出閘門結論。
4. **第 2 輪定點演練**：實跑沒有自然出現 🔴，要刻意演練一次，例如在 ai-nexus 以 `/shan-skills:shan-code-review m2-00a S1 a793583` 審 `e8320dd`，預期範圍非空。
3. **golden diffs 太簡單**（`results.md` 基準一節的觀察 1）：基準就已 8/8 命中，量不出改善。要加「規則只寫在既有程式碼慣例裡」「缺陷在 diff 外的呼叫端」「大 diff 夾帶多個小問題」這類案例。

建議順序：先做 golden diffs 並跑一次現行審查當基準，再修審查缺陷，才能比較修改前後的命中率與誤報。

| 項目 | 檔案 | 來源 |
|---|---|---|
| golden diffs 評測：5～8 個埋雷 diff＋1～2 個乾淨 diff，先跑現行審查當基準 | `evals/`（新增評測案例與說明） | R-4 |
| 修第 2 輪審查的定點範本（範圍為空 12 次） | `skills/shan-code-review/SKILL.md`、`skills/shan-implement/SKILL.md` | 第 2.1 節、R-1 |
| 字數上限改密度規則；規範面讀 `findings.md`、範圍問題交需求面；規範面查呼叫端與設定檔、migration | `skills/shan-code-review/references/standards-axis.md`、`intent-axis.md`、`SKILL.md`、`agents/shan-review-standards.md` | R-2 |
| 決定 M1 試行中的未提交修改去留（決策委派段落、草稿區契約、`agents/shan-decision-advisor.md`、`docs/coordinate-spec.md`） | 工作區 | 第 4c 節 |
| `guard.yaml` 新增 `deny_push`；git 護欄涵蓋 PowerShell 工具 | `hooks/hooks.json`、`scripts/guard-git.sh`、`skills/shan-setup/guard-template.yaml`、`tests/guard-test.mjs` | A-1 |

### 階段 1：驗證機制

| 項目 | 檔案 | 來源 |
|---|---|---|
| tree hash 驗證印記（寫入與比對） | 新增 `scripts/` 腳本；`shan-implement` 驗證閘門；config D 節欄位 | C-1 |
| 「沒在目標環境實跑過不能勾完成」 | `skills/shan-implement/SKILL.md` | C-1 |

**實作狀態（2026-12-12）：已實作，尚未在 ai-nexus 實跑。** 分支 `feat/workflow-v3-phase1`：`verify-stamp.sh` 與 21 個測試案例 `e5276d9`、skill 與草稿區契約接上印記 `663e003`。與草案的差異：`check` 加上 `--allow`，放行驗證後才改的任務勾選與進度文件，否則 Step 8「先勾選再 commit」必然不符。

**設計（使用者 2026-12-12 核可）**

1. **先 stage、再驗證、再 commit**：實作者把要 commit 的檔案 `git add` 好才跑完整驗證。印記記的是當下 index 的 tree（`git write-tree`），也就是「即將 commit 的內容」；commit 之後比對 commit 的 tree 與印記，相同才算驗證過。驗證失敗時不會多出修正 commit，commit 前也已經有證據。
2. **新增 `scripts/verify-stamp.sh`**（跨專案，任何驗證指令都能包）：
   - `run <印記檔> -- <完整驗證指令>`：開始前要求追蹤中的檔案沒有未 stage 的修改；記下 index tree 與「未追蹤且未被忽略」的檔案清單；執行指令並把輸出存成 log；結束後重算 tree，期間有檔案被改就判印記作廢；寫出印記（tree、指令、起訖時間、結束代碼、log 路徑、未追蹤檔清單）
   - `check <印記檔> [commit]`：commit 的 tree 等於印記的 tree、且結束代碼為 0 才通過，否則列出原因
3. **未追蹤檔只記錄不拒絕**：專案裡常有使用者自己的未追蹤文件（ai-nexus 就有），全面拒絕會讓每一棒都卡住。印記列出清單，`check` 時提醒「這些檔案參與了驗證卻沒有進 commit」。
4. **`shan-implement`**：Step 7 的完整驗證一律經 `verify-stamp.sh run`，印記放 `<草稿區>/<slug>/verify-S<X>.json`；Step 8 commit 後立刻 `check`，不符就重跑驗證，不可沿用舊印記；交給審查的「驗證：」字串附上印記比對結果。
5. **勾選完成的條件**：tasks 或計畫項目要勾選，必須「印記相符」且「實跑有證據或寫明不適用的理由」；實跑是「未跑」時不勾，標「未驗證」並在 `findings.md` 記一筆待辦。
6. **`shan-code-review`**：有印記時，fork 自己跑一次 `check`（秒級），不符就判待確認。
7. **草稿區契約**登記 `verify-S<X>.json`；新增 `tests/verify-stamp-test.mjs`，涵蓋：正常通過、有未 stage 修改時拒絕、驗證期間改檔判作廢、commit 後多改一個檔的不符、驗證失敗的結束代碼。
8. **ai-nexus 實跑**：拿 M2 第 0 步的下一個項目跑一棒，確認印記能包住 `tools/verify-remote.ps1` 與本機備援 `verify-queue.ps1`。

專案端（ai-nexus M2 第 0 步，不在 shan-skills）：worktree 驗證隔離、把 M1 盤點的模式寫成 ArchUnit／CPD 等機器檢查、刪掉專案指引對應列（B-1、C-2）。

### 階段 2：spec 層

| 項目 | 檔案 | 來源 |
|---|---|---|
| design 三層（tasks 回指驗收測試延到階段 3，見 2-8） | `skills/shan-to-spec/SKILL.md`、`skills/shan-setup/spec-format-default.md` | E-1 |
| 計畫項目的風險等級欄位（寫在計畫項目上，spec 不重複） | `skills/shan-setup/config-template.md`（A 節計畫檔） | 2-1、2-4 |
| config 樣板：K 節風險觸發條件、J 節決策委派預設關；guard 樣板 `risk_high_paths` | `skills/shan-setup/config-template.md`、`guard-template.yaml`、`SKILL.md` | 2-2、2-5、2-6、4-1 |
| 升級偵測腳本與測試 | 新增 `scripts/risk-check.sh`、`tests/risk-check-test.mjs` | 2-2、2-7 |
| 依風險決定第 2 輪、commit 後偵測升級 | `skills/shan-implement/SKILL.md` | 4b.2 審查列、2-7 |
| spec-qa 檢查三層（第 3 層內容視為缺陷） | `skills/shan-spec-qa/SKILL.md` | E-1 |

### 階段 3：驗收先行

| 項目 | 檔案 | 來源 |
|---|---|---|
| 驗收棒：只讀 spec 與測試共用元件、寫驗收測試、紅燈檢查、停用標記、驗收條件清單、`demo.md`、`_Acceptance:` 回指 | 新增 `skills/shan-acceptance/SKILL.md`；清單與 `demo.md` 格式在 `skills/shan-setup/spec-format-default.md` | 第 4 節、G-1、1-4～1-6 |
| 鎖定驗收測試：清單 `鎖定：是` 時拒絕改清單與測試，只放行刪除停用標記行 | `scripts/guard-protected-paths.sh`、`tests/guard-test.mjs`、guard 樣板 `acceptance_manifests` | 1-2、1-6、1-7 |
| 地圖第一棒為驗收棒（S0） | `skills/shan-plan/SKILL.md` | 第 4.1 節、1-8 |
| 實作棒：讀清單、刪自己任務的標記、勾選前驗收測試要綠、驗收有錯走開票 | `skills/shan-implement/SKILL.md`、`docs/scratch-contract.md` | 1-2、1-6 |
| 需求面審查改為核對驗收測試與 spec；實作棒只准刪標記 | `skills/shan-code-review/SKILL.md`、`references/intent-axis.md` | 第 4.1 節、1-8 |
| 完成標準以指令證明時寫出指令與預期結果 | `skills/shan-setup/config-template.md`（A 節計畫檔）、`skills/shan-implement/SKILL.md` | M2-00c 改善點 5、1-4 |
| config E 節「驗收測試」欄位、shan-setup 會問 | `skills/shan-setup/config-template.md`、`SKILL.md`、`guard-template.yaml` | 1-4、1-7 |

### 階段 3b：審查第三軸（可與階段 2、3 並行）

| 項目 | 檔案 | 來源 |
|---|---|---|
| 第三軸「執行期與安全」審查者：只在高風險觸發時開（審查自己判），與兩軸平行，結果一樣並排回報；只審 diff 加一層呼叫端、既有問題標 `[LEGACY / UNTOUCHED]`、🔴 附重現 | 新增 `agents/shan-review-runtime.md`、`skills/shan-code-review/references/runtime-axis.md`、`SKILL.md`；草稿區契約「審查方式」行 | R-3、3b-1、3b-2 |
| Spring Boot 審查包：依專案實際版本載入；每條標明能否機器化，能的附 grep 快篩 | 新增 `skills/shan-code-review/references/stacks/spring-boot.md` 與快篩規則、`scripts/stack-scan.mjs` 與測試；config D 節「審查包」欄位 | R-3、3b-3、3b-4 |
| 累積的已裁決不修 🟡 彙整 | 新增 `scripts/review-yellow.mjs` 與測試 | R-4、3b-6 |
| golden diffs 的高風險案例，確認第三軸有命中；時光機回測的做法與腳本 | `evals/review-golden/` | R-4、3b-5 |

專案端（ai-nexus）：Gate 審查紀錄盤點補「累積的已裁決不修 🟡 是否疊成結構債」，條文在瘦身 plan.md 時一起寫（3b-6）；回測題目清單放專案端（3b-5）。

### 階段 4：技術顧問（可與階段 2、3 並行）

| 項目 | 檔案 | 來源 |
|---|---|---|
| 去錨定（兩段呼叫）、固定 `fable`、「列出／只記錄」分級、四類交回、委派範圍擴大到協調者層 | `agents/shan-decision-advisor.md`、`skills/shan-implement/SKILL.md`（決策委派）、`skills/shan-setup/config-template.md`（J 節）、`docs/scratch-contract.md`（`auto-decisions.md`） | 4-1、4-2、4-4～4-6 |
| 盲測校準的做法 | `scripts/advisor-blind-test.mjs` 與測試、WORKFLOW.md；專案的里程碑 Gate 引用 | 4-3、4-7 |

### 階段 5：協調者

| 項目 | 檔案 | 來源 |
|---|---|---|
| 依本檔改寫協調規格 | `docs/coordinate-spec.md` | 第 4d、4g 節 |
| 協調者 skill：前置批次、自動模式範圍、`start_session` 派工、回報、`state.md`、每項目換手、依風險的項目閘門、核准綁 SHA、推播 | 新增 `skills/shan-coordinate/SKILL.md` | A-1～A-3、P-1、P-2、5-2～5-4 |
| 狀態腳本：任務生命週期、固定欄位回報、核准 SHA 比對、產生 `state.md` | 新增 `scripts/coord-state.mjs` 與測試 | 5-2、5-3 |
| `shan-implement`、`shan-acceptance` 開放模型依 brief 呼叫 | 兩支 SKILL.md、README | 5-1 |
| 狀態檔、回報寫進草稿區契約；逾時或工具故障時閘門的處置寫進 config K 節 | `docs/scratch-contract.md`、`skills/shan-setup/config-template.md` | 第 4d 節、借鏡項目 |
| 回歸 eval：brief 指名時 sub session 自行呼叫 `shan-implement` | `evals/cases.md` | A-2 |

### 下個里程碑要觀察的指標

- 測試假綠次數、驗收棒開票次數、紅燈檢查抓到的先綠測試數（第 4 節）
- design 行數、同步 commit 數、實作層委派決策數、重複實作與命名不一致的 🟡 數（第 4f 節）
- 技術顧問盲測一致率、顧問推翻實作者傾向的次數（第 4c 節）
- 每個項目找人的次數（目標 3 次左右）、審查修正 commit 數與 🔴 數（第 4d 節）
- golden diffs 的命中率與誤報率（每次改審查都跑）；第三軸抓到、兩軸沒抓到的 🔴 數（第 4h 節）

### 之後

- Antigravity 版：Claude Code 版改完並在 ai-nexus 跑過一次後再移植（第 4h 節）。

## 9. 交接：目前進度與下一步（2026-12-15 更新）

新 session 接手時先看 [roadmap.md](./roadmap.md)，再讀本節，依需要回頭看第 6～8 節。進度勾選以 roadmap.md 為準，本節記的是分支與環境的細節。

### 9.1 現況

**shan-skills**（GitHub）

- 本機在 `feat/workflow-v3-phase1`，已 push。相對 `master` 有 9 個 commit：實跑改善點 5 個（`b592cf0`～`343936f`）、階段 1 設計草案 `bcd4b45`、階段 1 實作 3 個（`e5276d9`、`663e003`、`86adfcd`）。**PR 尚未合併**（PR #11 只含階段 0 本體，已合併）。
- `~/.claude/skills/shan-skills` 是指向本 repo 工作樹的 junction：ai-nexus 讀到的就是目前 checkout 的分支。合併前不要隨意切分支。
- 測試：`node tests/guard-test.mjs`、`node tests/verify-stamp-test.mjs` 皆全部通過。

**ai-nexus**（公司 GitLab，push 需要 VPN）

- `feat/m2-00a-web-layer-rule`（`48b8ab6`、`a793583`、`e8320dd`）：M2 第 0 步第一項，web 層 ArchUnit 規則。**未 push、未開 MR。** plan.md 的「M2 第 0 步」段落只在這條分支上。
- `chore/guard-deny-push`（`f00dc51`）：`.shan/guard.yaml` 新增 `deny_push: true`。**未 push、未開 MR。** 目前 checkout 在這條。
- 兩條的 MR 資訊在實跑 session（`local_e40d4806-a1f7-4267-888d-d120cd13b6c1`）的回覆裡；`deny_push` 會擋 agent，push 要使用者在自己的終端機執行。
- 未追蹤的 `docs/discussions/DG-JWT-回覆*.md` 是使用者自己的檔，不要動、不要納入 commit。
- config D 節仍缺「實跑驗證」欄，下一棒 `shan-implement` 會附上建議的一行請使用者貼上。

**2026-12-15 補充（階段 5 實跑後）**

- shan-skills `feat/workflow-v3-phase5`（從 `master` 分出，階段 4 已合併為 PR #15）：協調者 skill、狀態腳本與依實跑報告的修正，**push 前先問使用者**；commit 訊息照通用描述的規則。
- ai-nexus 實跑：協調者 #1 `local_1501815e…`、#2 `local_b6ac774a…`；M2-00f `claude/m2-00f-web-id-method-ref-3379bc`（遠端 `396cebf`）、M2-00g `claude/m2-00g-date-adapter-whitelist-907540`（遠端 `e15ea13`，疊在 M2-00f 上），都已 push、狀態 done。MR 先開 M2-00f，合併後再開 M2-00g。報告與狀態檔在主 checkout 的 `.scratch/coordinator/`（實跑時的舊慣例；之後改 `.scratch/coord/<範圍代號>/`）。
- 報告裡留給使用者決定、這次沒改的：沒有。閘門就緒是否推播已定案為「範圍內工作停下時推播一次」；回報後使用者在 sub session 問閘門的事，請他到協調者回覆；狀態目錄改為一個範圍一個。
- 本機未合併的 `feat/implement-model-invocation`（`209c0a9`）的想法已在階段 5 重新實作（5-1），分支仍保留，刪不刪由使用者決定。

**2026-12-14 補充（階段 4 完成後）**

- shan-skills `feat/workflow-v3-phase4`（從 `master` 分出，階段 3 已合併為 PR #14）：技術顧問升級與依 M2-00e 實跑報告的修正，**push 前先問使用者**。commit 訊息依新規則寫成通用描述（shan-skills 是 public，不提專案名與項目編號；路線圖與本檔照舊可提）。
- ai-nexus `claude/m2-00e-timezone-rule-f2c268`（4 個 commit，遠端 `58b5922`），使用者已 push 並開 MR。worktree 在 `.claude/worktrees/sleepy-mendel-c83696`；驗收報告 `.scratch/m2-00e/phase4-validation.md`、盲測問卷 `.scratch/m2-00e/blind-phase4.md`。
- 顧問固定 `model: fable`，但實跑時回報看不到實際模型；已要求顧問回報第一行寫模型 ID，下次實跑核對。
- 本機未合併的 `feat/implement-model-invocation`（`209c0a9`）照舊保留給階段 5。

**2026-12-14 補充（階段 3 完成後）**

- shan-skills `feat/workflow-v3-phase3`（從 `master` 分出，階段 1、2 已合併）：階段 3 實作與依 M2-00d 實跑報告的修正，**push 前先問使用者**。進度與待辦以 `roadmap.md` 為準。
- 本機另有未合併的 `feat/implement-model-invocation`（`209c0a9`，屬階段 5 範圍：讓 sub session 能自行呼叫 `shan-implement`）。**不要合併、不要刪除**，留給階段 5 決定。
- ai-nexus `claude/m2-00d-fullwidth-id-0ae6c9`（9 個 commit，遠端 `d3b7cc9`），worktree `D:\nec\00_dev-projects\nec-ai\ai-nexus\.claude\worktrees\m2-00d-fullwidth-id-0ae6c9`；使用者已 push 並開好 → `main` 的 MR。驗收報告 `.scratch/m2-00d/phase3-validation.md`、鎖定探針 `.scratch/m2-00d/lock-probe.md`（在該 worktree）。
- 實跑時 session 都在 worktree 裡：hook 原本以 `CLAUDE_PROJECT_DIR`（主 checkout）為專案根，worktree 的驗收鎖與預設分支檢查都失效，已修（`scripts/lib.sh`）。之後的實跑照常開 worktree 即可。

**2026-12-14 補充（階段 2 完成後）**

- shan-skills `feat/workflow-v3-phase2`（從 `feat/workflow-v3-phase1` 分出）：階段 2 實作與依 M2-00c 實跑報告的修正，**未 push**。進度與待辦以 `roadmap.md` 為準。
- ai-nexus `claude/m2-00c-it-wait-helpers-85ad45`（4 個 commit：`00da57b` 風險設定、`10b85bc` plan、`b844e65` 實作、`af32f61` 審查修正），worktree `D:\nec\00_dev-projects\nec-ai\ai-nexus\.claude\worktrees\m2-00c-it-wait-helpers-85ad45`，疊在未合併的 `feat/m2-00b-arch-rules` 上，**未 push**。push 指令與 MR 資訊在實跑 session `local_a847bd15-7fd5-4c3c-aa5a-23332dd4296a` 的回覆；驗收報告 `.scratch/m2-00c/phase2-validation.md`、三層量測 `.scratch/m2-00c/phase2-layers.md`（在該 worktree）。
- 實跑 session 無法自己呼叫 `shan-implement`（`disable-model-invocation`），要使用者在該 session 輸入 `/shan-skills:shan-implement <slug> S<X>`；brief 不要寫讀檔備援。

**2026-12-14 補充（階段 1 實跑後）**

- ai-nexus `feat/m2-00b-arch-rules`（`15523e6`、`cea2071`、`d5ba967`）在 worktree `D:\nec\00_dev-projects\nec-ai\ai-nexus\.claude\worktrees\m2-00b-0009d4`，**未 push、未開 MR**；push 指令與 MR 資訊在實跑 session `local_07006925-8a5f-4dec-850b-c9f31ea714ca` 的回覆裡。驗收報告在該 worktree 的 `.scratch/m2-00b/phase1-validation.md`，需由使用者複製到主 checkout。
- 使用者的主 checkout 停在自己的 `chore/ci-workflow-rules`（未 push 的 CI 修改），之後的實跑一律開獨立 worktree。
- 進度勾選以 `roadmap.md` 為準；本節的 9.2、9.3 是 2026-12-14 早上的快照，已過時的部分以 roadmap.md 為準。

### 9.2 實作藍圖進度

| 階段 | 狀態 |
|---|---|
| 0 小修正 | 完成，已在 ai-nexus 實跑（M2-00a）；實跑改善點已修 |
| 1 驗證印記 | 已實作與測試；**尚未在 ai-nexus 實跑** |
| 2 spec 層（design 三層、風險等級、config 風險觸發條件） | 未開始。**待決**：計畫項目格式（風險等級、驗收條件位置）是否在本階段定案，實際搬遷 plan.md 留到最後（第 9.4 節排程） |
| 3 驗收先行 | 未開始 |
| 3b 審查第三軸與 Spring Boot 審查包 | 未開始 |
| 4 技術顧問升級 | 未開始 |
| 5 協調者 | 未開始 |

### 9.3 建議的下一步（依序）

1. **ai-nexus：push 兩條分支並開 MR**，先合併 `chore/guard-deny-push`，再合併 `feat/m2-00a-web-layer-rule`（M2 第 0 步的段落要進 main，下一個第 0 步項目才有地方加）。
2. **shan-skills：開 `feat/workflow-v3-phase1` → `master` 的 PR 並合併**（PR 資訊見對話紀錄或依本節自擬）。
3. **階段 1 的 ai-nexus 實跑**：在 ai-nexus 開新 session，挑 M2 第 0 步的下一項（候選：M2-00a 階段曾提出的 C2「時區只能來自 `TaipeiTime`」，或 `review-patterns.md` 其他能寫成機器檢查的模式），跑一棒並確認：印記包住 `verify-remote.ps1` 與備援 `verify-queue.ps1`、commit 後 `check` 相符、`--allow` 只放行勾選與進度文件、fork 有自行比對印記。報告比照 `.scratch/m2-00a/phase0-validation.md` 寫一份。
4. **順手做第 2 輪定點演練**：在 `feat/m2-00a-web-layer-rule` 上另開乾淨視窗執行 `/shan-skills:shan-code-review m2-00a S1 a793583`，預期範圍 `a793583...e8320dd` 非空。
5. 實跑沒問題後進**階段 2**，先決定計畫項目格式要不要在此階段定案。

### 9.4 排程與約定（使用者決定）

- 順序：shan-skills 階段 1～5 → 瘦身 ai-nexus 的 `docs/plan.md`（約 236KB，第 7 節進度紀錄占一半）→ 才開始 M2 功能開發。
- 每個階段的 ai-nexus 實跑用 **M2 第 0 步的驗證基礎建設項目**，不用 M2 功能項目。
- 每個階段完成後先在 ai-nexus 實跑，再進下一階段。

### 9.5 其他待處理

- golden diffs 補較難的案例（現有案例基準就 8/8，量不出改善）
- ai-nexus F1：`long` 型別網址參數的全形數字已由 M2-00d 處理（階段 3 實跑）；M2-00a 規則抓不到方法參考那一半，要不要另開項目由使用者決定
- Antigravity 版：審查清單與階段 1 的修改，待主版本在 ai-nexus 實跑過再移植
- `docs/coordinate-spec.md` 已過時，階段 5 依第 4d、4g 節改寫
