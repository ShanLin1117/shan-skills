# `.shan/config.md` 樣板

寫進專案的 `.shan/config.md`。**第一行的格式標記與章節標題固定不變**——其餘 shan-* skill 靠它們定位。
每節填不上就寫 `不適用`，不要留空。

> **`<!-- shan-config: v2 -->` 是這份檔案的「格式版本」，不是 shan-skills 的版本號。**
> skill 開場讀它，用來判斷這份 config 有沒有「B 節的每棒必讀段」與「G 節的三個政策欄位」。
> 沒有這一行，skill 只能假設欄位都在，然後在缺欄位時行為錯亂。
> 這個數字**只有在樣板的章節結構真的改變時才往上加**，與 commit、tag、發布一概無關——
> shan-skills 本身不發版本，改動就 commit。

<template>

<!-- shan-config: v2 -->
# shan-skills 專案設定

> 本檔是給 AI agent 讀的專案事實。**只記查不到、或查起來貴的東西**；會過期的當下狀態一律寫成查詢方式。
> 機器可讀的護欄在 `.shan/guard.yaml`，由 hook 強制；本檔是人讀的版本。

## A. 路徑與 spec 格式

- **角色輪廓**：`pg` | `sa`（省略視為 `pg`；`sa` 是 SA 的文件專案，D、E、F、G 節填「不適用」）
- **草稿區**：`<例：.scratch/>`（工作中的中間產物；已在 .gitignore 內。檔案契約見 shan-skills 的 `docs/scratch-contract.md`）
- **Spec 目錄**：`<例：docs/specs/<feature-slug>/>`
- **Spec 檔案**：`<例：requirements.md / design.md / tasks.md>`
- **格式契約**：`<指向專案內的契約檔，例：docs/specs/SPEC-FORMAT.md>`
- **寫入方式**：skill 一律先寫草稿到草稿區，經使用者核可後才進 Spec 目錄
- **計畫檔**（選填）：`<例：docs/plan.md；或「不適用」>`——計畫項目（一個可交付的工作單位，有沒有開 spec 都算）所在的檔案。每個項目底下一行風險，由人在開工時點頭：高寫 `風險：高（觸發：<K 節類別>）`，中、低寫 `風險：中（理由：<為什麼不是高，一句話>）`；skill 從這裡讀項目的風險等級。沒有計畫檔或項目沒寫風險時，一律當「中」。項目的完成標準要用指令或 grep 證明時，**寫出指令與預期結果**（例：`git grep -n "Long.parseLong" -- src/main/java/**/web/` → 無輸出），不要只寫「以 grep 確認」；有 spec 的項目改寫在驗收清單
- **交接物**（團隊流程才需要；沒用到的寫「不適用」，skill 看這裡決定要不要走那一段）：
  - **需求分析書**：命名 `<例：<功能名稱>_SA>`；格式契約 `<例：docs/specs/SA-FORMAT.md>`；docx 對應檔 `<例：docs/specs/docx-mapping-SA.json>`
  - **系統設計書（SD）**：`有` | `無`（**不分輪廓都要填**；欄位缺漏時 skill 視為「無」）；命名 `<例：<功能名稱>_SD>`；格式契約 `<例：docs/specs/SD-FORMAT.md>`；docx 對應檔 `<例：docs/specs/docx-mapping-SD.json>`
  - **codebase 參考路徑**（唯讀）：`<例：D:/dev/xxx-backend；SA 不在程式專案下作業時填這個；沒有就寫「由 prompt 指定」>`
- **受保護路徑**（與 `.shan/guard.yaml` 一致；hook 會拒絕寫入）：
  - `<例：docs/specs/**/requirements.md、design.md — 已核可的規格>`
  - `<例：db/migration/V*.sql — 已套用的 migration>`
  - 例外（可寫）：`<例：docs/specs/**/tasks.md — 勾選任務>`
  - 例外（可寫）：`<例：docs/specs/**/acceptance.md、demo.md — 驗收棒產出；鎖定改由清單本身的「鎖定：是」控制>`

## B. 領域文件讀取順序

### 每棒必讀（流程性規範，不論做什麼都要先讀）

1. `<例：CLAUDE.md — 全域護欄>`
2. `<例：docs/git-workflow.md — 分支、commit、審查節奏>`
3. `<例：docs/testing-strategy.md — 測試基底與慣例>`

### 依主題選讀（領域規範，愈靠近要動的東西愈後讀）

1. `<例：docs/steering/ — 跨 spec 規範，依主題選讀>`
2. `<例：<spec 目錄>/<feature>/ — 該功能的權威定義>`

缺漏時**靜默略過**，不要提示缺少、也不要主動建議建立。

**詞彙來源**：`<例：per-spec 的 ## Glossary；跨 spec 共用詞看 CLAUDE.md 模組架構段>`

## C. 事實查核對照表

agent 自己查，不要拿去問使用者。

| 要確認什麼 | 去哪查 |
|---|---|
| class / method 是否存在 | `<例：Grep src/main/java/>` |
| DB 欄位與表格名稱 | `<例：src/main/resources/db/migration/V*.sql>` |
| 設定鍵 | `<例：src/main/resources/application.yaml>` |
| 依賴與版本 | `<例：pom.xml>` |
| `<其他>` | `<路徑>` |

## D. 技術棧與指令

- **語言 / 框架**：`<例：Java 21 / Spring Boot 3.5 / Maven>`
- **建置**：`<例：./mvnw clean package -DskipTests>`
- **快速測試**：`<例：./mvnw test>`
- **完整驗證**：`<例：./mvnw verify>`
- **啟動**：`<例：./mvnw spring-boot:run -Dspring-boot.run.profiles=dev>`
- **外部前置**：`<例：Docker Desktop（整合測試用）、PostgreSQL 18>`
- **實跑驗證**：`<例：啟動服務後以 curl 打本棒新增的 endpoint 並檢查回應與 DB 紀錄；或「不適用：純函式庫，無可啟動的主流程」>`——測試綠燈之外，把本棒改動真的跑起來看一次的做法。不適用要寫理由，不要留空
- **完整 log 位置**（選填）：`<例：tools/verify-remote.ps1 的完整 log 在 %TEMP%\verify-remote-<slot>.log；或「不適用：完整驗證的標準輸出就是完整 log」>`——完整驗證指令只印摘要、完整 log 另存時填。shan-implement 驗證結束後會把它複製進草稿區，避免下次驗證就被覆寫
- **印記放行路徑**（選填）：`<例：docs/plan.md；或 docs/specs/**/tasks.md>`——驗證之後才改、不影響建置的勾選與進度文件。commit 後比對驗證印記時只放行這些路徑；沒填就放行本棒的任務文件
- **審查包**（選填）：`<例：spring-boot boot=4.0 java=25 postgres=18；或「不適用」>`——高風險項目加開的「執行期與安全」審查會載入的技術棧檢查清單。第一個字是審查包名稱（shan-code-review 的 `references/stacks/<名稱>.md`），其後是專案實際版本，用來跳過不適用的條目並篩選快篩規則

## E. 測試慣例

- **測試基底 / 共用 fixture**：`<例：BaseIntegrationTest（共用容器）、BasePropertyTest（獨立容器）>`
- **選擇原則**：`<例：能用切片測試就用；碰 DB 一律繼承 BaseIntegrationTest；不用 @DataJpaTest>`
- **測試命名**：`<例：@DisplayName("Req 2.3: WHEN ... THEN ...")，前綴回指驗收條件>`
- **外部服務不可用時**：`<例：Docker 失連即停下告知使用者，禁止跳過整合測試——本專案無 H2 fallback>`
- **驗收先行**（選填）：`開`（預設：有 spec、而且有對外行為可以觀察的項目，第一棒先寫驗收測試）| `關`（不開驗收棒 S0，由實作棒照驗收條件寫測試）。`關` 的代價：出題與答題是同一個 session
- **驗收測試**（選填，用驗收先行時填）：`<例：放 src/test/java/<模組>/，類別名 <功能>AcceptanceIT，@DisplayName 以「A<N> Req X.Y:」開頭；單跑 ./mvnw verify -Dit.test=<類別>；停用標記 @org.junit.jupiter.api.Disabled("acceptance-pending <slug> A<N>")>`——shan-acceptance 寫驗收測試與紅燈檢查、shan-implement 解除停用時照這裡。沒填就用格式契約的預設

## F. 任務切法

- **slicing**：`horizontal` | `vertical`
- **共同要求**：每個任務結束時綠燈可 commit；spec 的依賴圖要標明阻塞邊

## G. Commit 慣例

- **格式**：`<例：Conventional Commits，type/scope 英文、描述繁體中文>`
- **Footer**：`<例：Refs: <spec-folder>/REQ-N；無對應 spec 時省略>`
- **禁忌**：`<例：不得出現 AI / Claude / GPT / LLM / 🤖 等署名；有 commit-msg hook 把關，不得用 --no-verify 繞過>`
- **分支**：`<例：feat/<spec-folder-name>；bug 用 fix/、雜項用 chore/>`
- **節奏**：`<例：絕不自動 commit；每個任務驗證通過後主動提請，列出檔案清單與訊息草稿，等使用者回「commit」>`
- **審查的輸入**：`commit 後的 diff` | `工作目錄亦可`
- **審查修正的 commit 政策**：`每輪一個 follow-up` | `整棒一個 follow-up` | `併入原 commit`
- **amend 政策**：`禁止` | `僅限未 push` | `不限`（與 `guard.yaml` 的 `deny_amend` 一致）

## H. 專案硬護欄

skill 執行時最常踩到的幾條。完整清單見 `<指向 CLAUDE.md 或等價文件>`。

- `<例：MUST NOT 直接修改 <spec 目錄> 下的文件——需求或設計要改，暫停、開票並告知使用者>`
- `<例：MUST 透過 RoutingChatModelClient 呼叫 LLM，不注入具體 provider>`
- `<例：MUST 在新增 @RequestParam / @PathVariable 時明確寫出 name=>`
- `<例：決策點一律兩案併陳 + 推薦立場，不得默默選最小 patch>`

## I. 對外動作

- **Remote**：`<例：客戶內網 GitLab／公司 GitLab／GitHub private／無 remote>`
- **預設姿態**：`<例：一切產出留在本機；push / 開 issue / 發 PR 一律需使用者明確同意>`
- **項目完成的依據**（選填，協調者用）：`遠端 SHA`（預設：使用者 push 後，遠端分支等於核准的 commit 才算完成）| `使用者核准`（在項目閘門核准就算完成，不比對遠端；沒有 remote 的專案選這個）

## J. 決策委派（選填，預設關閉）

- **狀態**：`關閉` | `開啟（<日期> 起）`——開啟後，shan-implement 遇到下列可委派的決策點，分兩段呼叫技術顧問 `shan-skills:shan-decision-advisor`（先只給問題、讓顧問獨立判斷，再續傳方案與傾向），判定「照做」就照做、不停下來問；每個決策記進 `<草稿區>/<slug>/auto-decisions.md`。commit 閘門逐則列出等級為「列出」的決策（改變對外行為、動到跨模組結構或共用元件、顧問與實作者傾向不同、依據薄弱），「只記錄」的只報則數；使用者可以推翻任何一則。本節不存在視為關閉
- **可委派**：
  - 確認要實作的任務（與 spec 的任務文件一致時）、確認測試切入點
  - 設計沒寫到的實作層決策（類別配置、方法拆分、沿用哪個既有元件、測試寫法），前提是不改變已核可的 design 決策
  - 審查的 🟡 裁決（修或不修）
  - spec 問題票中只需把 design 文字同步成既有實作、或屬實作層取捨，不改需求與 design 決策者
  - `<選填，協調層：分流（要不要開 spec）｜驗證失敗的處理方式｜停下條件中屬於判斷的部分——要委派就列出來>`
- **必須交回使用者**（技術顧問的「四類」：定義正確的、不可逆或對外的、改變規則的、只有人知道的事實）：
  - commit 點頭與 I 節的對外動作
  - 修改 requirements、新增或修訂 ADR、改變已核可的 design 決策
  - 放寬或刪除 H 節護欄、架構規則或測試
  - 超出計畫項目或 spec 任務範圍、新增相依套件或基礎設施
  - 改變完成標準的涵蓋對象（擴大、縮小、新增例外），或決定完成標準用什麼判準驗證
  - 涉及 K 節高風險觸發條件本身的決策
  - 讀取或搬動機密、刪除或重命名既有檔案
  - 審查 🔴 的有異議項目；驗證連續失敗 3 輪；外部服務不可用；前面棒次漏審

## K. 風險分級（選填）

項目的風險等級決定審查輪數與項目閘門要看什麼；「高」的類別另外決定 `shan-plan` 哪些任務要單獨一棒、`shan-spec-qa` 審多深、`shan-coordinate` 要不要建議開 spec。本節不存在時，所有項目當「中」，這三支改用樣板的預設類別。

- **高**（任一成立即為高；依專案調整）：`<例：權限、認證、session｜migration 與資料搬遷｜交易與鎖｜稽核｜機密與個資｜log 遮蔽規則｜對外介面契約（URL、錯誤代碼、對外 API 欄位）>`
- **低**：`<例：文件、介面文字、範本、設定值、有完整測試保護的重構>`
- **中**：其餘
- **每棒審查輪數**（選填）：`高 2；中 有 🔴 才跑第 2 輪；低 有 🔴 才跑第 2 輪`——左邊是預設值，沒寫這個欄位就照它。每個等級各選一個值：`1`（只審一輪）、`有 🔴 才跑第 2 輪`、`2`（必跑第 2 輪）；要寫就三個等級都寫，寫錯 skill 會停下來問。設成 `1` 的代價：第 1 輪的 🔴 修正只經過完整驗證，不會再有人審。不影響審查面向與 🔴 必修
- **項目總審**（選填）：`不做`（預設，沒寫就照它）｜`高風險`｜`全部`——所有棒次做完、進項目閘門前，要不要對整個項目再審一次，只找跨棒問題（沒人做的需求、棒與棒對介面理解不一致、重複邏輯）。實作棒不到 2 棒的項目一律不做；寫錯 skill 會停下來問。代價：每個項目多一個 session 與 2～3 個審查者，修了東西要重跑完整驗證，可能再加一輪複查
- **逾時或工具故障時的閘門**（選填，協調者自動模式用）：驗證逾時、外部服務不可用、審查或子代理中斷時怎麼處置。`<例：高風險項目擋下並通知；中、低風險記錄原因後放行其他項目，該項目留到項目閘門>`。沒寫就照這個例子。中斷或額度耗盡的審查一律不算「沒有問題」
- **可機器偵測的高風險路徑**：列在 `.shan/guard.yaml` 的 `risk_high_paths`（行尾註解寫對應的類別），與本節一致。實作中 diff 碰到就自動升為高；**只升不降**，途中任何人都不降級。glob **寧寬勿漏**：誤升級的代價只是多跑一輪審查，漏升級的代價是高風險改動少了把關。認為是誤升級時，在項目的風險行加 `；異議：<理由>`（不降級），累積幾筆再回頭調 glob

</template>

---

## 填寫檢查

- [ ] 第一行是 `<!-- shan-config: v2 -->`
- [ ] A–I 每節有內容或明確寫 `不適用`（`sa` 輪廓的 D、E、F、G 一律 `不適用`）；J、K 選填，有寫就要完整
- [ ] K 節列為可機器偵測的類別，在 `guard.yaml` 的 `risk_high_paths` 都有對應的 glob
- [ ] B 節分成「每棒必讀」與「依主題選讀」兩段；git 流程與審查節奏類的文件在必讀段
- [ ] G 節的「審查的輸入」「審查修正的 commit 政策」「amend 政策」三欄都選定一個值
- [ ] A 節的受保護路徑與 `.shan/guard.yaml` 的 `protected_paths` / `allowed_paths` 一致
- [ ] 沒有任何一行是「一個指令就查得到的當下狀態」（版號、檔案數、目錄清單）
- [ ] 格式契約指向**專案內**的檔案，不是把契約內容複製進來
- [ ] 交接物欄位：用到的有值，沒用到的寫「不適用」；docx 對應檔裡的範本路徑真的存在
- [ ] 護欄那節只放最常踩的幾條，不是把 CLAUDE.md 整份搬過來
