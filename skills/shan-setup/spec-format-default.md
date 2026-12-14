# Spec 格式契約（預設）

專案還沒有既成 spec 慣例時用這份。`shan-setup` 會把它複製進專案（預設 `docs/specs/SPEC-FORMAT.md`），之後就是**專案的資產**——要改直接改專案裡那份，不要改 skill 裡的樣板。

## 為什麼是三份

三份文件的存活週期不同，混在一起長期會爛：

| 檔案 | 性質 | 讀取時機 |
|---|---|---|
| `requirements.md` | **資產**，功能上線後仍有效 | 寫測試、review、日後回歸 |
| `design.md` | **資產**，跨功能被引用 | 實作時、下個功能碰到同區域時 |
| `tasks.md` | **耗材**，全打勾後只剩歷史 | 切 session、實作打勾 |
| `acceptance.md` | **資產**，驗收測試的索引；實作期間鎖定 | 驗收棒產出、人審清單、實作與審查核對 |
| `demo.md` | **耗材**，項目閘門時給人照著操作 | 項目閘門 |

小功能可以只寫 `requirements.md` + `tasks.md`，跳過 `design.md`——但別把設計決策塞進 requirements。

`acceptance.md` 與 `demo.md` 由驗收棒（`shan-acceptance`）在 spec 定案後產出，只有**有對外邊界**（HTTP、畫面）的項目才有；格式見下面「驗收」一節。

**團隊流程下三份文件的作者不同**：`requirements.md` 是 SA 簽出的契約，`design.md` 與 `tasks.md` 是 PG 寫的。三份之間的交接機制（`## Release Info`、`**Based on:**`）見 shan-skills 的 `docs/scratch-contract.md`。

---

## 標題契約

標題**必須逐字相符**（可在後面加冒號 + 中文副標題）。QA 與消費端 skill 靠它定位。

### `requirements.md`

```markdown
# Requirements Document: <中文副標題>

## Introduction
<一到兩段：這個功能解決什麼問題、對誰>

## Glossary
<本 spec 引入的領域詞彙；一詞一行，附「不要說成 X」的反向詞條>

## Requirements

### Requirement 1 — <標題>

**User Story:** 身為 <角色>，我想要 <功能>，以便 <效益>

**Rationale:** <選填：不顯而易見的業務規則為什麼是這樣；PG 看不到 SA 的審訊記錄，這行是理由唯一的傳遞管道>

#### Acceptance Criteria

1. WHEN <觸發條件> THEN <系統> SHALL <可觀察行為>
2. IF <前置狀態> THEN <系統> SHALL <可觀察行為>
3. WHERE <適用範圍> THE <系統> SHALL <可觀察行為>

## Release Info
<團隊流程交接區塊，格式見草稿區契約：Status / Rev / Released / Change Log>
```

驗收條件用 **EARS** 句式（WHEN / IF / WHERE / WHILE + SHALL），一條一個可觀察行為。編號 `<需求編號>.<條件編號>` 是後續一切回指的錨點：測試名稱、commit footer、審查對照。

**不要寫**：檔案路徑、class 名、程式碼片段。那些屬於 `design.md`，而且會過期。

### `design.md`

```markdown
# Design Document: <中文副標題>

## Overview
<第一行：**Based on:** requirements rev N>
## Architecture
## Components and Interfaces
## Data Models
## Resolved Decisions
## Error Handling
## Testing Strategy
```

- **Resolved Decisions** 是本專案的 ADR 等價物。一條一個決策，編號 `D1` / `D2`，寫下**選了什麼、為什麼、放棄了什麼**。只記三者皆成立的決策：難以逆轉、沒有脈絡會讓人困惑、真的有取捨。
- `Overview` / `Architecture` / `Components and Interfaces` / `Data Models` 必要；其餘視功能取捨。
- **只寫決策與對外契約，不寫單一任務的內部細節。** design 分三層（完整規則見 shan-skills 的 `docs/design-layers.md`）：
  1. **必寫**：D 編號決策；對外契約（URL、資料表與 migration、錯誤代碼、權限、稽核事件）；交易邊界、鎖順序、安全邊界
  2. **必寫**：跨任務共用元件的名稱與一句話職責（不寫簽章）、要沿用的既有元件、模組或 package 歸屬
  3. **不寫**：單一任務內部的類別結構、方法簽章、建構子、DTO 欄位清單、Map 鍵、log 與例外訊息字串、頁面細部呈現——實作時才知道最好的寫法，寫了就要同步

### `tasks.md`

```markdown
# Implementation Plan: <中文副標題>

## Overview
<這份計畫共幾個任務、採哪種切法（horizontal / vertical）>

## Tasks

- [ ] 1. <任務標題>
  - <子項：具體要做的事>
  - <子項>
  - _Requirements: 1.1, 1.3_
  - _Acceptance: A1, A2_

- [ ] 2. <任務標題>
  - _Requirements: 2.1_

## Task Dependency Graph
<哪些任務阻塞哪些；無阻塞者標明可立即開始>

## Notes
```

- 每個任務結尾**必須**有 `_Requirements: X.Y_` 回指——沒有回指的任務，代表它在做沒人要求的事。
- `## Task Dependency Graph` 是必要章節，別漏。
- 一個任務 = 一次聚焦改動 = 一個 commit。
- 子項寫**做什麼與完成標準**，不寫要建哪些類別、方法怎麼拆（design 第 3 層的內容也不搬到這裡）。
- `_Acceptance:` 由驗收棒補上，回指 `acceptance.md` 的清單編號：**做完這個任務時這幾條驗收測試要綠**。一條驗收只回指一個任務（要好幾個任務才會綠的，回指最後那個）；沒有驗收測試的任務不寫這行。

### 驗收：`acceptance.md` 與 `demo.md`

```markdown
# Acceptance: <中文副標題>

- **Based on**: requirements rev N
- **鎖定**：否（驗收棒進行中）
- **紅燈檢查**：YYYY-MM-DD，`<指令>`，紅 N／先綠 M（log：<草稿區>/<slug>/acceptance-red.log）

## 清單

| 編號 | REQ | 驗收條件（一句話） | 層 | 測試方法 | 紅燈檢查 |
|---|---|---|---|---|---|
| A1 | 1.1 | <可觀察行為> | HTTP | `<測試類別>#<方法>` | 紅：預期 404 `NOT_FOUND`，實際 200 |
| A2 | 1.3 | <可觀察行為> | 指令 | `<指令>` → 預期：<輸出或結束代碼> | 紅：目前輸出 3 行 |

## 不寫驗收測試的條件

| REQ | 理由 |
|---|---|
| 2.2 | <沒有對外邊界的內部行為，由實作的單元測試涵蓋> |

## 鎖定檔案

- `<驗收測試檔路徑>`

## 借用元件

- `<測試共用元件路徑>`：<借來做什麼，例如登入、組不合法的 ID>

## 修訂記錄

- YYYY-MM-DD · S0 · 初版
```

- **層**只有三種：`HTTP`（打 URL、看狀態碼與 JSON）、`畫面`（E2E）、`指令`（跑指令或 grep，看輸出或結束代碼）。`指令` 列的測試方法一定寫出**指令與預期結果**，實作完成時照跑、把輸出當證據
- **紅燈檢查**欄：`紅：<預期什麼，實際什麼>`，或 `先綠：<理由>`（還沒實作就綠的，要使用者在清單閘門確認過）。拒絕類的條件斷言要看拒絕原因（錯誤代碼），不能只看狀態碼——沒有端點也會回 404
- **鎖定**：驗收棒進行中寫 `否（驗收棒進行中）`，驗收棒收尾改成 `是`。之後只有使用者能解鎖（改成 `否（票 NN）`），驗收棒修訂完再改回 `是`。鎖定時 hook 拒絕改這份清單與「鎖定檔案」列出的測試（`.shan/guard.yaml` 的 `acceptance_manifests`）
- **鎖定檔案**一行一個、反引號包住、從專案根起算；hook 只認這一節
- **借用元件**：驗收測試借用的測試共用元件，只限產生輸入、送出請求的；斷言與預期值不得來自它們。借用元件**不鎖**（實作棒常需要替它們加多載），但實作棒改到時審查要逐行看是否只為了讓驗收變綠。沒有借用寫「無」
- 每條 REQ 驗收條件要嘛有 A 編號，要嘛列在「不寫驗收測試的條件」並附理由，不可兩邊都沒有
- **停用標記**：還沒實作的驗收測試，每個測試方法帶一行停用標記，內含 `acceptance-pending <slug> A<N>`。刪掉這一行就要能編譯並啟用測試，所以標記自成一行、不依賴 import。例：JUnit 5 `@org.junit.jupiter.api.Disabled("acceptance-pending <slug> A3")`；Playwright 在測試本體第一行寫 `test.fixme(true, "acceptance-pending <slug> A3");`。實作棒只能刪自己任務的標記行；全部刪完＋完整驗證通過＝驗收全綠

```markdown
# Demo: <中文副標題>

> 由 acceptance.md 衍生，項目閘門時想自己操作就照著做，不強制。

- **啟動**：`<一行指令>`
- **測試帳號**：<帳號與取得方式；不寫密碼本身，寫從哪裡取得>
- **前置資料**：<沒有就寫「無」>

## 步驟

1. <操作>（A1）→ 預期：<畫面或回應>
```

步驟 3～5 個，挑最能讓人看見這個項目做了什麼的路徑；HTTP 項目的操作寫成可以直接貼上的 `curl`。

---

## 三份之間的一致性

這三條是 `shan-spec-qa` 的機械檢查項：

1. `tasks.md` 每個 `_Requirements:` 引用的編號，在 `requirements.md` 裡真的存在
2. `requirements.md` 每個驗收條件，至少被一個任務涵蓋（沒有孤兒需求）
3. `design.md` 提到的元件，在 `tasks.md` 裡有對應任務（沒有畫了不做的設計）

有 `acceptance.md` 時，驗收棒收尾時再自檢兩條：

4. `tasks.md` 每個 `_Acceptance:` 引用的編號在 `acceptance.md` 存在，每個 A 編號恰好被一個任務回指
5. `requirements.md` 每個驗收條件，在 `acceptance.md` 要嘛有 A 編號、要嘛列在「不寫驗收測試的條件」
