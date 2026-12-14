---
name: shan-to-spec
description: 把定案的決策綜合成 spec 草稿，寫進草稿區等使用者核可後才進 spec 目錄。依上游產物自動選模式：有 SA 簽出的 requirements（與 SD）就只產 design 與 tasks（接力模式）；沒有就由決策一路產出 requirements、design、tasks（單人模式，即最初的行為）。也處理 requirements 釋出新 rev 後的修訂，以及發現需求疑義時的退回。當使用者說「產設計」「寫 design」「寫 tasks」「拆任務」「需求改版了」「shan-to-spec」，或 requirements 已到手、技術決策已定案要進入規格階段時使用。輸入是 SA 的 requirements，不是需求本身——需求沒成形請 SA 用 shan-grill-sa 與 shan-to-req；技術決策要先問用 shan-grill；產好的 spec 要品保用 shan-spec-qa；要排開發計畫用 shan-plan。
disable-model-invocation: true
---

# Shan To Spec — 決策 → 規格

把已定案的決策綜合成 spec 草稿。**不面談**，只綜合。

**這支 skill 不預設團隊裡有 SA。** 它看上游產物存不存在決定做什麼（見 Step 0）；缺上游時降級成自己補上，不是停下來。「簽出」與「版次比對」是**交接**用的機制，只有真的收到別人交付的檔案時才適用。

**接力模式下，requirements 與 SD 是別人的契約，不是你的草稿。** 這支 skill 不改它們一個字——有疑義退回 SA，不自己補、不默默猜。

**權威順序**：`requirements.md`（行為）> SD（DB、介面、流程契約）> `design.md`（SD 之下的實作決策）。SD 已定的不重寫、不推翻；`design.md` 只記 SD 沒覆蓋的決策（模組切分、交易實作方式、測試切入點等），並用 `依 SD「<功能段落>」` 引用 SD 已定的部分。

全程繁體中文（台灣用語）輸出。文件標題依格式契約可能要求英文，見 Step 1。

---

## Step 0：判定模式

先看上游產物，決定這次是哪種模式。**判定結果要在開場一句話告訴使用者**，他不同意就以他為準。

| 條件 | 模式 | 行為 |
|---|---|---|
| `<草稿區>/<feature-slug>/handoff-in/requirements.md` 存在 | **接力模式** | 別人交付的 requirements（與 SD）是唯讀契約：要求 `Status: released`；config A 節「系統設計書」為「有」就要求 SD 已到手；只產 design 與 tasks |
| 沒有 `handoff-in/`，但 `spec-draft/requirements.md` 存在（自己用 `shan-to-req` 產的） | **單人模式（已有需求）** | 以它為需求輸入。`Status` 不是 `released` 就**提示一次**（建議先 `shan-spec-qa` 再簽出），**不擋**。SD 存在就讀、不存在就繼續，DB 與介面決策寫進 `design.md` |
| 兩者都沒有 | **單人模式（全鏈）** | 本 skill 自己從 `grill.md` 產出 requirements、design、tasks 三份（最初的行為）；決策不分標籤全部取用 |

單人模式下，config 的「系統設計書」即使寫「有」而 SD 文件不存在，**不要停下來**——告訴使用者「config 寫有 SD 階段、但沒有 SD 文件，本次視為沒有」，繼續。

---

## Step 1：載入

1. **`.shan/config.md`** —— 缺就提示一次可跑 `/shan-skills:shan-setup`，**然後照樣進行**（草稿區預設 `.scratch/`、事實查核自行探索、格式契約用 skill 附的預設樣板；不要因為沒有 config 就停下來）；首行不是 `<!-- shan-config: v2 -->` 就提示一次「config 是舊版」，以現有內容繼續
2. **格式契約** —— config **A 節**指向的那份，**只取 design 與 tasks 的部分**。標題、必要章節、生成標頭一律以它為準，本 skill 不重述任何模板。config 沒有指向契約時，用 `${CLAUDE_SKILL_DIR}/../shan-setup/spec-format-default.md`，並在交付時說明
3. **requirements（輸入）** —— 依 Step 0 的模式：
   - 接力模式：讀 `handoff-in/requirements.md`（唯讀）。`## Release Info` 的 `Status` 不是 `released` 就**停下來**，要 SA 先簽出；記下 `Rev`
   - 單人模式（已有需求）：讀 `spec-draft/requirements.md`，記下 `Rev`（若有 Release Info）；`Status` 不是 `released` 只提示一次
   - 單人模式（全鏈）：沒有 requirements 可讀；Step 5a 由本 skill 產出
4. **系統設計書（輸入，唯讀）** —— 看 config **A 節「系統設計書」**：
   - 「無」或欄位不存在：跳過
   - 「有」：讀 `handoff-in/<名稱>_SD.md`（優先）或 `.docx`；沒有 `handoff-in/` 時，讀 `doc-draft/<名稱>_SD.md`。**接力模式**下 SD 須已 `released`、沒有就停下來；**單人模式**下沒有就跳過、不擋（見 Step 0）（用 `python -X utf8 ${CLAUDE_SKILL_DIR}/../../scripts/docx/docx_dump.py <檔案>` 傾印）。（接力模式下沒有 SD 就停下來，告訴使用者 SD 還沒到。）讀它的 `## Release Info`：接力模式下 `Status` 非 `released` 就停下來；記下 SD 的 `Rev` 與 `Based on`。只有 docx 時沒有 Release Info，交付時註明「SD 為 docx，無法比對 rev」
   - 接力模式下 SD 的 `Based on` 與 requirements 的 `Rev` 不一致：**停下來**，告訴使用者 SD 尚未跟上最新需求。單人模式只提示
5. **決策來源** —— `<草稿區>/<feature-slug>/grill.md`。
   - 接力模式：只取**無標籤**的決策（PG 端 `shan-grill` 產的實作決策）。`[業務]`、`[設計]` 標籤的決策是 SA 端產 requirements／SD 時用的，**不重新當成 design 決策**，要引用就引用 requirements 或 SD
   - 單人模式：**全部決策都取**，標籤只用來區分階段，不影響取用
   - 沒有 grill.md 就從當前對話綜合，交付時說明「本次沒有 grill 記錄，決策來自對話」
6. **跨棒事實** —— `findings.md`（若存在；格式見草稿區契約）。前一輪實作查證出來、spec 該吸收的事實
7. **需求疑義** —— `req-questions.md`（若存在）。已 `answered` 的疑義，答覆已反映在 requirements 的新 rev 裡，不必再處理
8. **專案脈絡** —— 依 config **B 節**順序讀；詞彙用 config B 節指定的來源，不自創同義詞
9. **Codebase** —— 探索要動到的區域。事實查核走 config **C 節**，不憑記憶斷言任何 class / 欄位 / 設定鍵存在
10. **既有 design / tasks** —— spec 目錄裡這個 slug 已有 `design.md`（或 `tasks.md`）時，讀它的 `**Based on:**` rev，進入 Step 2 的修訂判斷

草稿區檔案格式一律依 `${CLAUDE_SKILL_DIR}/../../docs/scratch-contract.md`（下稱**草稿區契約**）。design 每一節寫到多細，依 `${CLAUDE_SKILL_DIR}/../../docs/design-layers.md`（下稱**三層規則**）。

### 份數與檔名由格式契約決定

Step 5–6 是兩個**角色**，不是固定檔名：

| 角色 | 承載什麼 |
|---|---|
| **設計**（how） | 架構、資料模型、介面契約、已定案決策 |
| **任務**（do） | 執行順序、依賴邊、回指標記 |

契約把兩個角色併在同一個檔，就寫進同一個檔；契約沒有某個角色，就跳過那一步。**MUST NOT 自行決定要產幾個檔**。

需求角色：**接力模式**由 SA 的 `requirements.md` 承擔，這裡**原樣複製**進 `spec-draft/` 讓三份成套，不加工；**單人模式（已有需求）**同樣沿用 `spec-draft/requirements.md`；**單人模式（全鏈）**由本 skill 在 Step 5a 產出。

---

## Step 2：新建或修訂

| 狀況 | 做法 |
|---|---|
| spec 目錄裡沒有這個 slug 的 design / tasks | **新建**，照 Step 3–7 |
| 有，且 `**Based on:**` 記的 requirements rev 與 SD rev **都等於**目前版本 | 沒有上游變動，不需要這支 skill；告訴使用者 |
| 有，且任一者**落後** | **修訂**，照下面的流程 |

### 修訂流程（requirements 釋出新 rev）

1. 把正式目錄的 design / tasks 複製到 `spec-draft/`，**在複本上改**（正式目錄受 hook 保護）
2. 讀 requirements 與 SD 的 `Change Log` 中**落差 rev 之間的每一則**（例如 design 基於 requirements rev 2、現在是 rev 4，就讀 rev 3 與 rev 4；SD 同理）。這是唯一的依據，不要比對兩版全文。SD 的變動（新增欄位、改 URL）和 requirements 的變動一樣處理：找出受影響的 design 決策與任務
3. 逐項處理，每個變動列出它影響的 **design 決策**、**元件／資料模型**、**任務**：
   - **新增 Req** → 補設計、**往後接號**新增任務
   - **修改 Req** → 找出受影響的決策與任務，改寫；改寫決策時保留編號，在決策內寫「rev N 修訂：<原因>」
   - **移除 Req** → 對應任務：**未勾選**的移除或改寫；**已勾選（已實作）**的不改寫，**另加新任務**處理拆除或調整，並開 `issues/` 票說明
   - Change Log 標「影響已實作行為」的項目，一律開票，不要悄悄當新功能處理
4. 編號永不重排、永不重用，與 requirements 的規則一致
5. 完成後 `**Based on:**` 更新到新 rev
6. 若已有 `session-map.md`，提醒使用者**重跑 `shan-plan`**（它會先讀修訂記錄、保留已完成棒次，不從零重切）

---

## Step 3：需求疑義檢查

讀 requirements 時，逐條問：**我能不能只靠這一條設計並寫出測試？**

出現下列任何一種，**不要猜、不要補**，寫進 `req-questions.md`（格式見草稿區契約）：

- 含糊（「適當」「盡快」）或無法觀察
- 兩條需求互相矛盾，或與 `findings.md` / codebase 查到的事實矛盾
- requirements 與 SD 互相矛盾（需求要求 A，SD 的流程做 B），或 SD 的 DDL／URL 與 codebase 現況衝突
- 少一個分支（錯誤路徑、權限差異、狀態轉換）
- 需求裡出現了技術實作字眼（那是不該出現的越界）

`針對` 欄可以寫 Req 編號，也可以寫 SD 的功能段落。每則疑義標**阻斷**：

- **阻斷＝是**（沒有答覆就無法設計該條）：寫進 `req-questions.md` 後，**對該條相關的設計暫停**。其餘不相干的部分可以繼續，但交付時要明講哪些被卡住
- **阻斷＝否**：寫下「PG 的暫定理解」，design 以它繼續，並在 design 對應處標**待確認（req-questions Q<N>）**

交付時把疑義清單列給使用者，讓他帶給 SA。

---

## Step 4：議定測試切入點（唯一的 checkpoint）

動筆之前，先勾勒**要在哪些測試切入點驗證這個功能**，把清單交給使用者確認。

**測試切入點**（英文常稱 seam）= 你觀察行為的公開邊界；測試從切入點進去，不伸進內部。挑選原則：

- **優先用既有切入點**，不要新增
- **用能到的最高測試切入點**——愈高，一個測試覆蓋愈多真實路徑
- **切入點愈少愈好**，理想是一個
- 真的需要新切入點，就提在你能提的最高點，並說明為什麼既有的不夠

一併對照 config **E 節**：這些測試切入點落在哪種測試型態，有沒有既有的 prior art 可以照著寫。

**這是本 skill 唯一會停下來等回覆的地方。** 切入點沒定就往下寫，等於整份 spec 的驗證面是猜的。修訂流程若測試切入點沒變，直接沿用既有設計的測試策略，不必再問。

---

## Step 5a：寫需求（僅單人模式全鏈）

沒有任何上游 requirements 時，本 skill 自己產出 `requirements.md`。**規則與 `shan-to-req` 相同，不在此重述**：讀 `${CLAUDE_SKILL_DIR}/../shan-to-req/SKILL.md` 的 Step 3（寫需求、交接可用性自檢）與 Step 4（Release Info，新需求），依 config A 節的格式契約 requirements 部分產出。差別只有兩處：

- 決策來源是 `grill.md` 的全部決策，不限 `[業務]` 標籤
- 沒有 SA 可以退回疑義：決策不足以寫出可驗收的條件時，列為「待確認」並在交付時請使用者裁決，**不要自己補**

產出的 `requirements.md` 帶 `Status: draft`、`Rev: 1`。簽出與否由使用者決定（單人專案可以不簽出，spec-qa 只提示）。

---

## Step 5：寫設計（how）

依格式契約產出。內容要求：

- **`**Based on:** requirements rev N`**（有 SD 時寫 `requirements rev N、SD rev M`）放在 `## Overview` 第一行（沒有 design 的小功能放 `tasks.md` 的 Overview）。單人模式全鏈、requirements 是本次自己產的，寫 `rev 1` 即可
- **決策編號要接續 `grill.md`。** 審訊的 `D1` 就是 design 的 `D1`。每條寫**選了什麼、為什麼、放棄了什麼**，審訊當時查到的支撐事實一併帶過來。沒有 `grill.md` 就從 `D1` 起編
- **沒有 SD 時，DB 與介面決策由 design 承擔**：資料表、欄位、URL、流程契約寫進 `Data Models`、`Components and Interfaces`（本來給 SD 的內容併進來），不要因為沒有 SD 就省略
- **每個設計決策回指它服務的 Requirement**（`serves Req 2.1`）。一個決策指不到任何需求，代表它在做沒人要求的事
- **測試策略直接寫 Step 4 議定的測試切入點**，附 config E 節對應的測試型態與 prior art
- **只寫第 1、2 層，不寫第 3 層**（三層規則）。第 1 層：D 編號決策、對外契約（URL、資料表與 migration、錯誤代碼、權限、稽核事件）、交易邊界與鎖順序與安全邊界。第 2 層：跨任務共用元件的名稱與一句話職責（不寫簽章）、要沿用的既有元件、模組或 package 歸屬。單一任務內部的類別結構、方法簽章、建構子、DTO 欄位清單、Map 鍵、log 與例外訊息字串、頁面細部呈現**一律不寫**——那些留給實作時決定，需要取捨的由實作那一棒經決策顧問記在 `auto-decisions.md`
  - grill 的決策本身就是第 3 層的內容時（例如「這個類別拆成兩個」），不寫進 design；在交付時列出「依三層規則未寫進 design 的決策」，讓使用者知道它們會在實作時重新決定
  - prototype 片段只在它比散文更精確地固定了一個第 1 層決策（狀態機、schema、對外介面形狀）時內聯，註明來自 prototype
  - **具體檔案路徑、行號、實作程式碼片段不要寫**（會過期）
- **牴觸既有決策就明講**，不靜默覆蓋（config B 節）
- **設計與需求打架**時，**不要用設計默默改寫需求**。需求有問題走 Step 3；設計上做不到就開 `issues/` 票，兩案併陳

---

## Step 6：寫任務（do）

依格式契約產出，切法看 config **F 節**：

- **`horizontal`** —— 同層聚焦（schema + 資料存取一組、業務邏輯一組、對外介面一組）。跨層太大的任務要拆。
- **`vertical`** —— 每個任務貫穿全層，完成即可獨立驗證。

**兩種切法的共同要求：**

- 每個任務結束時**綠燈可 commit**
- 每個任務標**依賴邊**，依格式契約的依賴圖章節呈現
- 每個任務都有**回指驗收條件**的標記——沒有回指的任務，代表它在做沒人要求的事，拿掉或補需求（補需求是 SA 的事，走 Step 3）
- 任務只寫**做什麼與完成標準**：要交付的行為、用到的第 2 層元件、回指的驗收條件。不寫要建哪些類別、方法怎麼拆——三層規則的第 3 層不寫進 design，也**不搬到 tasks**
- 每個驗收條件**至少被一個任務涵蓋**——沒有孤兒需求。標為「已移除」的需求不需要、也不可以被任務回指
- 任務大小以「一個乾淨的 context window 做得完」為上限

**大範圍機械式重構是切法的例外。** 改用 **expand–contract**：先 expand（新舊並存）→ 分批遷移呼叫點（每批一個任務、都被 expand 擋住、批批綠燈）→ 最後 contract（沒有呼叫者了才刪舊的）。清單**必須以一個 integrate-and-verify 任務收尾**。

---

## Step 7：交付

產出寫進 `<草稿區>/<feature-slug>/spec-draft/`：`requirements.md`（接力模式與已有需求的單人模式為原樣複製，**逐字相同**；單人全鏈為 Step 5a 的新檔）、SD md（若有，原樣複製）、`design.md`、`tasks.md`（依格式契約）。然後：

1. 列出產出的檔案與各自規模（幾個決策、幾個任務）；修訂時列出**每則 Change Log 影響到的決策與任務**
2. 摘要 Step 4 議定的測試切入點
3. 列出 Step 3 寫進 `req-questions.md` 的疑義（阻斷與否），請使用者帶給 SA
4. 列出依三層規則**沒寫進 design 的 grill 決策**（若有），註明實作時會重新決定
5. 點出你在綜合過程中**自行補的假設**（`grill.md` 沒講、你依 codebase 現況推斷的），逐條列出讓使用者複核
6. 若吸收了 `findings.md` 的事實，列出哪幾條被寫進了哪些驗收條件或決策
7. 告訴使用者下一步：跑 `/shan-skills:shan-spec-qa` 品保，通過後再由**他自己**把三份搬進 config A 節的 spec 目錄

**MUST NOT 直接寫入 spec 目錄。** 那道搬遷動作是人工核可閘門，hook 也會擋。

---

## 完成條件

- `spec-draft/` 的份數與檔名符合格式契約，標題與必要章節**逐字相符**
- 接力模式：`spec-draft/requirements.md` 與（若有）SD 副本，與來源**逐字相同**（`diff` 為空）；單人全鏈：requirements 已產出且通過交接可用性自檢
- design 標明 `**Based on:**`，rev 等於 requirements（與 SD）目前的 `Rev`
- design 沒有與 SD 重複或矛盾：SD 已定的以引用呈現，沒有另寫一套
- design 與 tasks 沒有三層規則第 3 層的內容
- 每個任務都有回指標記，每個（未移除的）驗收條件都被至少一個任務涵蓋
- 每個決策都有人拍過板（來自 `grill.md`，或使用者明確授權），且回指它服務的需求
- 需求疑義已寫進 `req-questions.md`，沒有被默默吸收
- 自行補的假設已逐條列給使用者
- spec 目錄**沒有被動過**

---

## 邊界

- **接力模式下 MUST NOT 修改 requirements 或 SD 的內容**，包括錯字與格式。發現錯誤走 `req-questions.md`。單人模式下 requirements 是自己的產物，可依使用者裁決修改。
- **MUST NOT 因為缺少 SA 文件、requirements 或 SD 就停下來**，除非 Step 0 判定為接力模式（那時缺的是別人的交付件）。缺上游時降級、自己補上、在交付時列為假設。
- **MUST NOT 面談。** 除了 Step 4 的切入點確認，不要問問題。需要釐清技術決策就回 `shan-grill`，需求疑義就退回 SA。
- **MUST NOT 寫實作程式碼**，也不要為了「證明可行」順手改 codebase。
- **MUST NOT 修改 spec 目錄下的既有文件**。牴觸既有 spec 的，寫進 design 的決策段明講，由使用者決定怎麼處理。
