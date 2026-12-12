---
name: shan-code-review
description: 審查一段異動的兩個面向 code review——規範面（是否符合專案慣例與設計品味）與需求面（是否忠實實作了 spec 或該次改動的意圖），兩個面向以平行唯讀 subagent 執行後於獨立協調者彙整並排回報。只在兩種情況使用：shan-implement 於 commit 後啟動的自動審查輪，或使用者明確呼叫 /shan-code-review。對話裡提到「審查」「review」「幫我看 diff」不算明確呼叫，勿自行選用。有 spec 就對照 spec，沒有就對照改動意圖。實作用 shan-implement，審 spec 文件本身用 shan-spec-qa。
---

# Shan Code Review — 兩個面向審查

透過 `run_workflow` 在**獨立於實作者之外的乾淨 context** 中執行審查：兩個面向各自跑在唯讀 subagent（`shan-review-standards` 與 `shan-review-intent`），最後由獨立的 `shan-review-coordinator` 彙整與裁定。作者沿著原本思路再走一次抓不到盲點；將審查與彙整都隔離開來，正是這支 skill 存在的目的。

審查 `HEAD` 與一個定點之間的異動，沿兩個面向：

- **規範面**（有沒有寫好）—— 這段程式符合專案的慣例與設計品味嗎？
- **需求面**（有沒有做對）—— 它忠實做到了 spec（或這次改動想達成的事）嗎？沒有 spec 時改看「這次改動想達成什麼、有沒有達成」

兩個面向以**平行 subagent** 執行，彼此 context 不互相污染，最後並排回報。

全程繁體中文（台灣用語）輸出。

**呼叫參數**：由使用者或 `shan-implement` 帶入（依序為 `feature-slug`、`棒次 S{X}`、`定點 ref`；可省略，缺的自己推）。

---

## Step 0：載入與前置判定

無法判定的事寫進報告的「無法審查的原因」然後結束，**不要猜**。

1. `.shan/config.md`——缺就在報告開頭註記「無 config，以自行探索為準」；首行不是 `<!-- shan-config: v2 -->` 就註記「config 為舊版」
2. 草稿區檔案格式依 [scratch-contract.md](../../docs/scratch-contract.md)（下稱**草稿區契約**）
3. **feature-slug**：參數有就用；沒有就從分支名（config G 節的分支命名）或 `git log` 的 `Refs:` footer 推；推不出來就標「無法判定 slug」，並以無 spec 模式繼續
4. **棒次 S{X}**：參數有就用；沒有就讀 `<草稿區>/<slug>/session-map.md` 找「範圍」最接近本次 diff 的那一棒；找不到就標「無棒次」

---

## Step 1：這是第幾輪？

看 `<草稿區>/<slug>/review-S<X>.md` 存不存在。**存在就是第 2 輪以後**——讀下方「多輪審查」那一節，它會改變範圍與分級規則。不存在就是第 1 輪，照常往下走。

---

## Step 2：釘定範圍

**在啟動審查 workflow 之前**把範圍釘死。壞掉的 ref 或空 diff 要在這一步結束，**不要炸在平行的 subagent 裡面**。

定點的來源依序：參數 → 第 2 輪以後取記錄檔上一輪標題「範圍 <定點>...<HEAD>」裡的 `<HEAD>`（上一輪審到的最後一個 commit。**不是修正 commit**：拿修正 commit 當定點，修正本身會被排除在範圍外，範圍變成空的）→ session 地圖「每棒開場固定動作」提到的上一棒最後 commit → `git merge-base <上游分支> HEAD`。

以 `run_command` 檢查：

```bash
git rev-parse <定點>                 # 先確認 ref 解得開
git log <定點>..HEAD --oneline       # commit 清單
git diff <定點>...HEAD               # 三點：與 merge-base 比較，排除定點分支自己的推進
git diff HEAD                        # 尚未 commit 的工作目錄異動
```

- diff **非空**才繼續；空就在報告寫「範圍為空」並結束
- 有未 commit 的異動時，依 config G 節「審查的輸入」決定：`commit 後的 diff` → 只審已 commit 的部分並在報告註明工作目錄有未納入的變更；`工作目錄亦可` → 一併納入
- **未被改動的行**只在「同一個被改的函式內、改動重新暴露或未修好既有問題」時才納入

---

## Step 3：找出兩個面向的依據來源

**需求面的依據**，依序找：

1. commit 訊息裡的 spec / 議題回指（依 config **G 節**的 footer 格式）
2. 參數給的 slug 對應到 config **A 節** spec 目錄下的 spec
3. 分支名對應的 spec
4. `shan-plan` 產的 session 地圖（幫忙定位本棒範圍，**但它不是依據**——spec 才是）

都找不到就切到**無 spec 模式**（改判改動本身的正確性），並在報告裡註明。

**規範面的依據**：config **B 節**「每棒必讀」的專案文件、config **E / G / H 節**，以及專案裡任何記載寫作規範的檔案。

---

## Step 4 & Step 5：啟動隔離審查 Workflow

### 主路徑：`run_workflow`（預設且優先）

以 `run_workflow` 執行 [code-review-workflow.py](../../scripts/code-review-workflow.py)（`ScriptPath` 指向 `<本skill目錄>/../../scripts/code-review-workflow.py`），並透過 `Args` 傳入 Step 0–3 整理好的參數：

- `slug`、`session_id`、`base_ref`、`round_num`（整數）
- `diff_cmd`、`commit_list`
- `config_path`（`.shan/config.md`）、`spec_path`（或 `"無 spec，走無 spec 模式"`）、`session_map_path`、`review_log_path`
- `standards_checklist_path`（[standards-axis.md](./references/standards-axis.md) 的絕對或工作區相對路徑）
- `intent_checklist_path`（[intent-axis.md](./references/intent-axis.md) 的絕對或工作區相對路徑）
- `verification_summary`（呼叫端提供的驗證結果原文；手動輪未提供則填 `"未提供，呼叫端補跑後自行確認"`）
- `run_verify_summary`（實跑驗證證據；未提供則填 `"未提供"`）
- `round2_rules`（第 2 輪起帶入下方「第 2 輪起的規則」全文）

`run_workflow` 會依序完成：
1. **平行執行**：以 `asyncio.gather(..., return_exceptions=True)` 同時跑 `shan-review-standards` 與 `shan-review-intent`，一個面向失敗時另一個照常完成。
2. **獨立彙整與裁定**：把兩個面向的回報交給獨立乾淨 context 的 `shan-review-coordinator`，並排呈現、不跨面向重排，對兩者分歧親自唯讀查證並裁定寫入 `### 有異議`。

發起 `run_workflow` 後若進入背景執行，**結束本輪工具呼叫並等待系統通知結果**，不要輪詢。

### 備援路徑（僅當環境不支援 `run_workflow` 時）

1. 在**同一輪**同時呼叫兩個 `invoke_subagent`：`TypeName="shan-review-standards"` 與 `TypeName="shan-review-intent"`，然後結束該輪工具呼叫等待兩者回覆。
2. 兩者都回覆（或任一方明確失敗）後，再呼叫 `invoke_subagent`（`TypeName="shan-review-coordinator"`）完成彙整與裁定。
3. `審查方式` 必須如實改寫為：`備援 invoke_subagent 雙面向平行（shan-review-standards / shan-review-intent），彙整於 shan-review-coordinator 完成`。

**MUST NOT 自己在本 context 內直接審、MUST NOT 在實作者 context 內替兩個面向彙整或裁定分歧。**

---

## Step 6：驗證結果（**不要自己跑完整套件**）

**MUST NOT 在審查過程跑 config D 節的完整驗證。** 那通常是分鐘級的，而呼叫端在 commit 之前已經跑過一輪（`shan-implement` Step 7）。在審查者或協調者那邊重跑只會把預算燒在等待上。

改成：

- **採用呼叫端提供的驗證結果**，原文寫進報告（指令、通過數、失敗數、被環境擋住的部分）與實跑驗證證據
- 呼叫端**沒提供**就在報告標「未提供，呼叫端補跑後自行確認」，**不要自己補跑**
- **唯一的例外**：審查者對某則發現非得跑起來才能確認成不成立時，跑**單一測試檔或單一測試方法**，並在報告寫明跑了什麼、為什麼

測試紅燈就讀 log、找根因、**寫進報告**，不修。外部服務不可用時照 config **E 節**處置，並在報告裡標明哪些驗證被擋住。

---

## Step 7：回報與待辦

報告格式如下（由 `shan-review-coordinator` 產出；呼叫端收到後原文轉述）：

```markdown
## 審查結果：[通過 / 有問題待修 / 待確認 / 無法審查]

**範圍**：<定點>...HEAD（N 個 commit）　**意圖依據**：<spec 路徑 | 無 spec 模式>
**審查方式**：獨立 workflow 的 shan-code-review，第 N 輪，兩個面向各一唯讀 subagent 平行（shan-review-standards / shan-review-intent），彙整於獨立 shan-review-coordinator 完成
> 有任何一個面向未執行，改寫成「<某面向> 未執行：<原因>」，判定降為待確認。
> **這一行必須如實描述實際發生的事**——它是日後檢查本機制有沒有失效的唯一證據。
**實跑驗證**：<呼叫端提供的實跑驗證證據 | 不適用：<理由> | 未提供>

### 需求面（有沒有做對）
<逐條驗收條件的狀態表；無 spec 模式改列「這次改動想達成什麼、有沒有達成」>

### 規範面（有沒有寫好）
> 沒發現就寫「無，程式整潔度良好」。

🔴 必修
- `path:line` — <問題> — <失敗情境> — **修法**：<具體怎麼改>

🟡 建議
［架構債型 — 附推薦立場］
- `path:line` — <問題>。**推薦改回正解**：<理由 + 不修的複利成本>
［裝飾性 — 中性列出］
- `path:line` — <觀察>

🟢 觀察
- <風格偏好>

### 有異議
<兩個面向判斷不一致之處與協調者的查證裁定；無就寫「無」>

### 測試結果
<呼叫端提供的驗證結果原文；未提供就寫「未提供，呼叫端補跑後自行確認」。若為查證某則發現而跑了單一測試，另列跑了什麼與結果>

### 結論
<各面向各自的發現數與該面向內最嚴重項；不要跨面向挑總冠軍>

### 呼叫端待辦
1. 把本報告**原文完整轉述**給使用者，不過濾、不淡化
2. 🔴 逐條查證（重現失敗情境或讀碼確認），成立就修、不成立列「有異議」附證據；🟡 列給使用者裁決，架構債型要帶推薦立場；🟢 不動
3. 修正後依 config G 節「審查修正的 commit 政策」提請 commit，提請時列出修了哪些 🔴 與有異議的項目
4. 依草稿區契約寫 `<草稿區>/<slug>/review-S<X>.md`（第 1 輪也要寫；「審查方式」那一行照抄上面）
5. 跨棒事實追加到 `findings.md`；spec 層級的問題在 `issues/` 開票；session 地圖與現況不符就改地圖並追加修訂記錄
6. 需要第 2 輪：另開乾淨視窗跑 `/shan-code-review <slug> S<X> <本輪審到的 HEAD>`（定點是本輪報告「範圍」寫的 HEAD，不是修正 commit，否則範圍為空）
```

**判定通過的條件**：需求面全數符合、規範面無 🔴、**兩個面向都確實執行過**、**有驗證結果且全綠**（或環境因素被擋住時明確標記）。🟡 / 🟢 不影響通過判定。

下列兩種情形一律判**待確認**，不得判通過：

- **任一面向未執行**
- **呼叫端未提供驗證結果**——手動輪常態不帶驗證結果，而審查流程不在審查 context 內跑完整套件，「沒有人跑過」不等於「跑過而且綠」。此時在「呼叫端待辦」加一條：**補跑 config D 節的驗證並自行確認結果**

「呼叫端待辦」是報告的一部分，**不可省**——呼叫端可能是 `shan-implement` 的自動輪，也可能是使用者手動另開的視窗；它們讀到的指令必須一樣。

---

## 多輪審查

第 1 輪的修正，**在此之前沒有任何人審過**——那是新產生的程式碼。所以修正之後值得再審一輪。但多輪有個真實的失效模式，必須同時煞住。

### 失效模式：越審越肥

審查者有「找到東西」的壓力——回報「無發現」看起來像沒盡力，於是每一輪**降低門檻**：第一輪報結構性問題，第二輪報命名，第三輪報「這裡可以抽個 helper」。而 🟡 建議天然偏向「增加」（抽 helper、加抽象、加旗標、加防禦），很少有審查建議「這段刪掉」。累積三輪，就是三層沒人要求的抽象。

### 第 2 輪起的規則

1. **範圍縮小。** 審查對象是**修正 commit 的 diff** 加上記錄檔裡標為「已修正」的項目——**不是整棒重掃**。重掃必然又挖出新的 🟡。
2. **只報 🔴。** 🟡 / 🟢 **停止產出**。裝飾性建議在第 1 輪就該講完了；第 2 輪還在報命名，那是門檻滑落，不是盡責。
3. **已裁決不修的不要再報。** 記錄檔的「已裁決不修」是使用者拍過板的，重報等於推翻他的決定。
4. **主動檢查上一輪的修正有沒有引入過度工程。** 用規範面第 8 條的「過度工程」那半邊掃自己造成的膨脹——為了修一個 🔴 而加的抽象、旗標、防禦，往往比原本的問題更貴。

### 收斂與硬上限

**停的條件**：🔴 歸零，**且**這一輪沒有新的結構性發現。

**硬上限三輪。** 第 3 輪還在出 🔴，**在報告裡明寫「已達三輪上限，建議上升」**——那代表問題不在程式碼，在 spec 或設計。繼續審只會在錯的層級打轉。把還沒解決的 🔴 整理出來，建議呼叫端回 `shan-spec-qa` 或重開設計討論。

---

## 邊界

- **MUST NOT 修改任何檔案。** 包括程式碼、spec、草稿區的記錄檔。審查產出只有報告；記錄檔由呼叫端依契約寫。
- **MUST NOT 執行任何 git 寫入指令**（commit、add、stash、checkout）。
- **MUST NOT 自行實作未完成的任務。** 只審已完成的部分；發現缺漏就指出來。
- **MUST NOT 跳過測試失敗。** 紅燈寫進報告。
- 對外動作依 config **I 節**——本 skill 從不做。
