# 草稿區契約

所有 shan-* skill 之間跨 session 傳遞狀態的唯一通道。skill 只引用本契約，**不得**在自己的 SKILL.md 裡另行描述這些檔案的格式。

路徑：`<草稿區>/<feature-slug>/`。草稿區由 `.shan/config.md` A 節指定，**必須**已在 `.gitignore` 內；沒有 config 時預設 `.scratch/`。

**每個 checkout 各有一份草稿區。** 在 git worktree 裡工作時，草稿區是該 worktree 底下的那一份，不是主 checkout 的；不要從 worktree 寫進主 checkout 的草稿區（harness 會擋，也可能弄髒使用者正在用的工作目錄）。需要把產物放到主 checkout 時（例如驗收報告），在交接裡寫明來源路徑，由使用者或協調者在收尾時複製。交接時一併寫出所在的資料夾（`git rev-parse --show-toplevel`），接手的人才知道要去哪一份草稿區找。

---

## 檔案總表

| 檔案 | 讀取者 | 寫入模式 | 生命週期 |
|---|---|---|---|
| `grill.md` | shan-to-sa、shan-to-req、shan-to-sd、shan-to-spec；shan-grill 與 shan-grill-sa 重開時 | 每輪追加 | 審訊定案後凍結；進入下一階段（如系統設計）可重開並接號 |
| `doc-draft/` | shan-grill（SA 系統設計階段）、shan-to-req、shan-to-sd、shan-spec-qa（只讀）、shan-to-spec（單人流程，讀已簽出的 SD）、shan-to-docx、使用者 | **已存在就不覆蓋**（人工可能編輯過），見該節 | 搬進文件目錄後留作歷史 |
| `spec-draft/` | shan-spec-qa、shan-to-sd 與 shan-grill（讀已簽出的 requirements）、shan-to-spec（單人流程）、shan-to-req（需求變更時讀既有 requirements）、使用者 | 覆寫 | 搬進正式目錄後留作歷史 |
| `handoff-in/` | shan-grill、shan-to-sd、shan-to-spec、shan-spec-qa | 整檔替換（人工） | SA 每釋出新 rev 就替換 |
| `req-questions.md` | 使用者、shan-grill-sa、shan-to-req、shan-to-spec、shan-spec-qa、shan-grill | 只追加；`Status:` 可改 | 至所有問題 `answered` 或 `withdrawn` |
| `qa-report.md` | 使用者、shan-plan | 每輪追加 | spec 定稿後凍結 |
| `session-map.md` | shan-implement、shan-code-review、shan-plan（重跑時）、shan-to-spec | 主體覆寫；`## 修訂記錄` 只追加 | 全案 |
| `findings.md` | 所有後續棒次、shan-plan、shan-to-spec、shan-decision-advisor | 只追加 | 全案 |
| `issues/NN-<slug>.md` | 使用者、後續棒次、shan-plan、shan-decision-advisor | 一票一檔；`Status:` 可改；`## Comments` 只追加 | 至 `resolved` |
| `review-S<X>.md` | 下一輪審查、shan-implement（開場與收尾檢查漏審）、shan-decision-advisor | 每輪追加 | 該棒收斂後凍結 |
| `review-FINAL.md` | 下一輪總審、shan-coordinate（閘門核對）、使用者 | 每輪追加，格式同 `review-S<X>.md` | 總審收斂後凍結 |
| `auto-decisions.md` | 使用者（commit 閘門）、shan-decision-advisor、後續棒次 | 只追加 | 全案 |
| `verify-S<X>.json`、`verify-S<X>.log` | shan-implement（commit 後比對）、shan-code-review（比對；沒附驗證結果時以它代替）、使用者 | 由 `scripts/verify-stamp.sh` 產生，不手寫；重跑時舊檔自動改名為 `verify-S<X>.<舊 tree 前 8 碼>.json／.log` 保留 | 該棒收斂後保留作證據 |
| `verify-S<X>.full.log` | 審查者、使用者 | 被包的驗證指令另有完整 log 時，由 shan-implement 在驗證結束後複製 | 同上 |
| `verify-FINAL.json`、`.log`、`.full.log` | 同 `verify-S<X>` 各檔 | 同上；只有項目總審修了東西、重跑驗證時才有，沒有修正就沿用最後一棒的印記 | 同上 |
| `acceptance-red.log` | 使用者、審查者、shan-acceptance（修訂時） | 由 shan-acceptance 的紅燈檢查產生，每次紅燈檢查覆寫 | 驗收棒收斂後保留作證據 |
| `coord/<範圍代號>/state.json` | shan-coordinate（含換手後的新協調者）、使用者 | **只經 `scripts/coord-state.mjs` 寫**，不手改 | 範圍做完後保留作紀錄 |
| `coord/<範圍代號>/state.md` | 使用者、新協調者 | 由腳本每次寫入時重新產生，不手改 | 同上 |
| `coord/<範圍代號>/notes.md` | shan-coordinate（各任協調者） | 協調者追加：使用者或開工 brief 給的額外要求、逐筆紀錄 | 同上 |

誰可以寫哪個檔，只看文末的「誰可以寫什麼」。

三條通則：

1. **只追加的檔案不得重排、不得刪除既有內容。** 要更正就追加一則「更正」，指明更正的是哪一則。
2. **日期一律用 `date +%F` 取得**，不憑記憶填。
3. **每棒開場固定讀**：`session-map.md` 的共通背景與本棒細節、`findings.md` 全文、`issues/` 中 `Status` 非 `resolved` 的票。這三份是上一棒留給你的全部脈絡。

---

## `grill.md`

格式由 `shan-grill` 定義（`shan-grill-sa` 沿用同一格式，差別只在「依據事實」指向 SA 文件而非 codebase），摘要：`## 已敲定決策`（D1、D2…，每條含問題／決定／理由／依據事實）、`## 待決`、`## 明確排除`。決策編號一經寫定不得重排，`shan-to-spec` 的設計文件直接接續同一組編號。

同一份 `grill.md` 可跨階段使用：業務審訊（`shan-grill-sa`）定案後，系統設計階段用 `shan-grill` 重開、**接續編號**。決策標題可加 `[業務]` / `[設計]` 標籤（`### D7 — [設計] …`）說明它屬於哪一階段，下游 skill 靠標籤挑自己要的決策。

## `spec-draft/`

份數與檔名由 config A 節指向的格式契約決定。SA 端 `shan-to-req` 只產 `requirements.md`；PG 端 `shan-to-spec` 產 `design.md`、`tasks.md`，並把 `requirements.md` 與（若有）`<名稱>_SD.md` **原樣複製**進來讓整套成套。每次執行覆寫自己負責的檔。使用者核可後**由使用者**搬進正式 spec 目錄，skill 不代做。

## `requirements.md` 的交接區塊

SA 與 PG 之間的契約是 `requirements.md`。不論專案的格式契約長怎樣，團隊流程下的 `requirements.md` **檔尾一律帶 `## Release Info`**（專案契約沒有這一節時照加，spec-qa 閘門 1 不視為違規）：

```markdown
## Release Info

- **Status**: draft | released
- **Rev**: 2
- **Released**: YYYY-MM-DD
- **Sources**: <選填：這版 requirements 依據哪些上游文件，例：功能_SA.md、功能_SA.docx（sha256 前 8 碼）>

### Change Log

- **rev 2** (YYYY-MM-DD)：新增 Req 2.4；修改 Req 1.2（<原因>）；移除 Req 3.1（<原因>）
- **rev 1** (YYYY-MM-DD)：初版
```

規則：

- **Status 由人翻**。`shan-to-req` 一律產出 `draft`；`shan-spec-qa`（需求模式）通過後，由 SA **手動**改成 `released` 並填 `Released` 日期。skill 不替人簽出
- **釋出後再改一個字，就是新 rev**：`Rev` +1、`Status` 回到 `draft`、`Change Log` 追加一則，再走一次 QA 與簽出
- **Change Log 以 Req / 驗收條件為粒度**（`Req 2.4`、`Req 1.2`），三種動詞固定：新增／修改／移除，每則附原因。它是 PG 修訂 design 與 tasks 的唯一依據
- **編號永不重用、永不重排**：被移除的需求保留標題，並標 `（已移除，rev N）`，驗收條件刪除。這個墓碑讓 `B − A` 涵蓋率比對與既有 commit 的 `Refs:` 回指不失效
- PG 端的 `design.md`（沒有 design 的小功能則 `tasks.md`）在 `## Overview` 第一行記 `**Based on:** requirements rev N`；有系統設計書時記 `**Based on:** requirements rev N、SD rev M`，供 spec-qa 比對

### 系統設計書（SD）的交接區塊

config A 節「系統設計書」為「有」的團隊，`<名稱>_SD.md` 檔尾同樣帶 `## Release Info`，欄位與規則同上，另加一欄：

```markdown
- **Based on**: requirements rev 2
```

- **SD 的 `Rev` 與 requirements 的 `Rev` 各自獨立。** 只改 SD（補一個欄位、調整一段 DDL）不讓 requirements 升版——PG 看 SD 自己的 Change Log 就知道動了什麼，不會被「需求沒變卻升版」誤導
- **`Based on` 把兩者綁住**：SD 宣告自己依據 requirements 的哪一版。requirements 升版後，SD 的 `Based on` 落後 = SD 尚未跟上，不得簽出
- **SD 必帶 `對應需求` 行**：每個功能段落底下有一行 `**對應需求**：Req X.Y, …`，專案的 SD 格式契約沒有這一行時照加（與 `Release Info` 同理，是交接機制要求的，不是格式偏好）。`shan-spec-qa` 靠它比對涵蓋
- SD 的 `Status` 同樣由人翻；SD 釋出後再改，同樣 `Rev` +1、`Status` 回 `draft`、清空 `Released`；Change Log 同樣以功能段落／Req 為粒度，動詞固定新增／修改／移除
- 轉成 docx 給客戶時，`Release Info` 整節由 docx 對應檔的 `skip_sections` 濾掉，不外流

### 交付件放哪（PG 端 `handoff-in/`）

SA 交付的檔由使用者手動放進 `<草稿區>/<slug>/handoff-in/`：

| 檔案 | 必要 | 說明 |
|---|---|---|
| `requirements.md` | 是 | 簽出的需求 |
| `<名稱>_SD.md` | SD 階段為「有」時是 | 簽出的系統設計書，**優先收 md**（才有 `Release Info` 可比對 rev）。單人流程沒有 `handoff-in/` 時，改讀 `doc-draft/` 裡已簽出的同名檔 |
| `<名稱>_SD.docx` | 否 | 客戶版／人工補過圖的版本。只收 docx 沒有 md 時，skill 用 `docx_dump.py` 讀文字，但**無法比對 rev**，spec-qa 會在報告註明降級 |

## `doc-draft/`

`shan-to-sa`、`shan-to-sd`、`shan-to-docx` 的產出：`<名稱>_SA.md`、`<名稱>_SD.md`、`<名稱>_SA.docx`、`<名稱>_SD.docx`。命名由 config A 節「交接物」決定。

這些檔案常被人手動改過（尤其是 docx 補了畫面圖），所以規則與其他草稿區檔案不同：**目標檔已存在就不覆蓋**。skill 停下來告訴使用者，由他決定換名（如加 `-v2`）、自己刪掉舊檔、或改為修訂既有檔。`md_to_docx.py` 本身也拒絕覆蓋既有輸出。

使用者核可後**由使用者**把檔案搬進專案的文件目錄；docx 補完圖片後也由使用者決定放哪。

## `qa-report.md`

```markdown
## 第 N 輪 — YYYY-MM-DD — 模式：需求 | 設計書 | 完整

### 閘門結果
| 閘門 | 結果 | 數字 |
|---|---|---|
| 1 格式 | ✅ / ⚠️ | |
| 1b 粒度 | ✅ / ⚠️ / 不適用 | 完整模式才有：第 3 層內容 N 處 |
| 2 識別字 | ✅ / ⚠️ | 可疑 N 個 |
| 3 機械 | ✅ / ⚠️ | 需求 N、驗收 N、涵蓋率 N% |
| 3b 交接 | ✅ / ⚠️ / 不適用 | 完整模式才有：Status、rev 比對、requirements 是否被動過 |
| 4 語意 | 執行 / 略過 | 阻斷級 N、文字層 N |

### 實質發現
### 粒度發現
### 文字層發現
### 不同意審查之處
### 未解決的開放決策
```

閘門 4 每跑一輪追加一節。**問題從結構性轉為文字層就是可以停的訊號**，這個判斷要寫在該輪結尾。

## `req-questions.md`

PG 端發現 requirements 有疑義時的**回流通道**，對應 `findings.md` 之於實作。**PG 不得自己改 requirements、也不得默默猜**——疑義寫在這裡，由使用者把檔案帶給 SA（兩個 repo 之間靠人搬）。SA 端把它放進自己的草稿區同名位置，由 `shan-grill-sa` 當前沿處理、`shan-to-req` 寫答覆。

```markdown
# 需求疑義 — <feature-slug>

> 只追加。PG 端提問，SA 端答覆。檔案由人在兩個 repo 之間搬運。

## Q1 — <一句話標題>

Status: open | answered | withdrawn
針對: Req 2.3（或 SD 的某功能段落，例：SD「例稿轉入」）
提問於: design 階段，基於 requirements rev 2
阻斷: 是 | 否
日期: YYYY-MM-DD

### 疑義
<哪裡含糊、矛盾、無法觀察或遺漏，引用 requirements 原文>

### PG 的暫定理解
<阻斷=否時必填：在答覆前 design 採用的解讀，design 的對應處標「待確認」>

### SA 答覆
<SA 端填：結論，與對應的 requirements rev>
```

- **阻斷=是**：沒有答覆就無法設計，`shan-to-spec` 停下來
- **阻斷=否**：以暫定理解繼續；SA 答覆與暫定理解不同時，走 requirements 的新 rev，PG 端依 Change Log 修訂
- 判準同 `findings.md`：「不問的話，PG 會做錯什麼？」講不出來的不是疑義

## `session-map.md`

主體格式由 `shan-plan` 定義。必要章節 `## 修訂記錄` 放在檔尾：

```markdown
## 修訂記錄

- YYYY-MM-DD · review-S8 第 2 輪 · S26 條目「以 ArchUnit 類別依賴斷言守門」改為「方法層級且排除第二呼叫點」 · 原寫法會產生恆綠的假守門
```

規則：

- 任何有權寫地圖的 skill（見「誰可以寫什麼」）發現地圖與現況不符，**改地圖本體，並在此追加一行**。錯的地圖留著比改掉更危險。
- **修訂記錄不得改寫 skill 的流程步驟。** 地圖只管範圍、護欄、檢查點、專案參數；流程以 skill 為準。實跑曾發生一棒把「審查改由使用者手動跑」寫進修訂記錄，之後五棒全部照做——讀到這種條目要追加一筆取代它，不是遵守它。
- 每行固定四段：日期 · 來源 · 改了什麼 · 為什麼。
- `shan-plan` 重跑時先讀修訂記錄，不從零重切。

## `findings.md`

跨棒事實：實作或審查過程中查證出來、spec 沒寫、且會影響後續棒次的東西。**S0 類的前置盤點也寫在這裡**，不另開檔。

```markdown
# 跨棒發現 — <feature-slug>

> 只追加。每則標明「發現於」與「影響」。

## F1 — <一句話標題>

- **發現於**：S1（任務 1.1）
- **影響**：S23、S24、S12
- **日期**：YYYY-MM-DD

### 事實
<查證到什麼，附檔案路徑或指令輸出>

### 對後續棒次的意思
<具體到「某棒的某個斷言要怎麼寫」的程度>
```

判準：「下一棒的人如果不知道這件事，會做錯什麼？」講不出來的不是 finding，不要寫。

## `issues/NN-<slug>.md`

spec 層級的上升票。skill 說「暫停並告知使用者」時，**同時開票**——對話會消失，票不會。

編號自 `01` 起，依相依順序（blocker 在前）。票頭固定三行：

```markdown
# NN — <一句話標題>

Status: open | ready-for-human | resolved
Blocked by: —
Spec 任務: 任務 1.3（S2）

> ⚠ 本票是 <spec 文字問題 / 設計矛盾 / 需求缺漏>，不是程式碼缺陷。
> **不得由 agent 直接修改 spec 目錄**（例外：項目最後一棒、使用者點頭後照下方「spec 修訂文字」同步）。

## 矛盾在哪 / 缺口在哪
<引用 spec 原文，附行號>

## 已採取的實作（若有）
<使用者裁決了什麼、程式碼現在怎麼做>

## 需要人做的事
<兩案併陳 + 推薦立場>

## spec 修訂文字
<選填：裁決後要改 spec 才寫。檔案、哪一節（D／Req 編號）、原文、改成什麼，寫到可以照抄。項目最後一棒照這段同步>

## Comments

- YYYY-MM-DD：<誰、說了什麼>
```

狀態字串：**config A 節若指向專案自己的 triage 標籤檔，以那份為準**；沒有就用下面三種：

- `open`：發現了，還沒整理成可裁決的形式
- `ready-for-human`：兩案併陳完成，等使用者拍板
- `resolved`：使用者裁決並落地（spec 已改，或明確決定不改）。在 `## Comments` 記錄裁決；有 `## spec 修訂文字` 的票，由同步的那一棒在 Comments 記下同步 commit 後改
- `decided-by-advisor`（只在 config J 節開啟決策委派時）：決策顧問判定可照做、已照推薦實作，等項目最後一棒照 `## spec 修訂文字` 同步後改 `resolved`；不擋後續棒次

**驗收票**：實作棒認為驗收測試有錯（斷言與 spec 不符、預期值錯、測試越過了對外邊界）時開的票，標題以「驗收：」開頭，`## 矛盾在哪` 寫 A 編號、測試方法與衝突的 spec 原文。驗收票**不得** `decided-by-advisor` 後由實作棒自己照做——驗收測試鎖著。裁決「驗收要改」之後，由使用者把 `acceptance.md` 的 `鎖定：是` 改成 `鎖定：否（票 NN）`，交給 `shan-acceptance` 修訂；裁決「驗收沒錯」就照驗收實作

不論哪一套，skill 讀票時把「非 `resolved`」一律視為未結；但 `decided-by-advisor` 只是 spec 文字待同步，不擋後續棒次。

## `review-S<X>.md`

由 **呼叫 `shan-code-review` 的那個 session** 寫，不是審查 subagent 寫。每輪追加：

```markdown
## 第 N 輪 — YYYY-MM-DD — 範圍 <定點>...<HEAD>

**審查方式**：fork 的 shan-code-review，第 N 輪，兩個面向各一 agent 平行（shan-review-standards / shan-review-intent），彙整於 fork 內完成
**判定**：通過 / 有問題已修正 / 待確認
**實跑驗證**：<跑了什麼、看到什麼（證據擇要）| 不適用：<理由> | 未跑：<原因>>
**印記**：<相符（tree <前 12 碼>，`verify-S<X>.json`）| 不符：<原因> | 無印記>
**風險**：<高／中／低>（<計畫項目標示 | 未標示，預設中>）；升級偵測：<未碰到 | 升為高：<檔案> 符合 <類別> | 已是高，命中 <檔案> | 未設定>；第 2 輪：<要跑 | 不跑>（<config K 節 | 預設>：<該等級的值>；本輪 🔴 N 則）

### 已修正（修正 commit: <sha>）
- 🔴 <問題> → <怎麼修的>

### 已裁決不修（使用者決定）
- 🟡 <問題> — 理由：<使用者給的理由>

### 有異議
- <審查者的判斷與呼叫端查證後的結論不同之處>

### 交接
- <留給下一棒或下一輪的事；跨棒的請同時寫進 findings.md>
```

**第 1 輪也要寫**。「審查方式」那一行是審查機制有沒有失效的證據，不可省——它**必須如實描述實際發生的事**：

- 高風險開了第三軸 → 寫「三個面向各一 agent 平行（shan-review-standards / shan-review-intent / shan-review-runtime）」，照抄報告那一行
- 有任何一個面向未執行 → 改寫成「<某面向> 未執行：<原因>」，判定降為待確認
- 彙整不是在 fork 內完成（報告是空的或只有半邊，由呼叫端拼起來）→ 如實寫出來，**不要照抄範本那句**

這一行是日後檢查審查機制有沒有失效的唯一證據，寫得漂亮而不屬實，等於把缺陷藏起來。

### 第 2 輪要不要跑

**這裡是唯一的判定規則**，各 skill 都照這一節，不另外寫一份。依項目風險（含實作中的自動升級，取升級後的等級）查 config K 節「每棒審查輪數」：

| 值 | 意思 |
|---|---|
| `1` | 不跑第 2 輪，本輪出過 🔴 也不加開 |
| `有 🔴 才跑第 2 輪` | 本輪出過 🔴 才跑 |
| `2` | 必跑，不論本輪結果 |

- **沒寫這個欄位（或沒有 K 節）就用預設**：高 `2`；中 `有 🔴 才跑第 2 輪`；低 `有 🔴 才跑第 2 輪`
- **寫了就要高、中、低三個都寫，而且只能用上表的值。** 缺等級或值不在表內，在開場就停下來，告訴使用者哪個等級寫錯、可用的值有哪些；**MUST NOT** 自己猜或改套預設
- 只決定要不要開第 2 輪。**不影響**：審查面向（高風險照樣開第三軸）、🔴 查證成立就必修、修正後重跑完整驗證、第 2 輪之後的收斂條件與三輪上限，以及使用者自己要求加跑
- 低風險項目出過 🔴 時，不論要不要跑，都在交接寫「低風險卻出 🔴，分級可能偏低」，留給項目閘門的人判斷
- 適用每一棒，包括驗收棒 S0。驗收測試鎖定後的修訂是新的改動，修訂後的那次審查照跑，不受這個欄位影響

### 項目總審要不要跑

項目總審是一個項目的所有棒次（含各棒的第 2 輪）做完後、進項目閘門前，對整個項目再審一次，只找單棒審查看不到的跨棒問題。棒次代號固定寫 `FINAL`，紀錄寫進 `review-FINAL.md`。**這裡是唯一的判定規則**，各 skill 都照這一節。

依 config K 節「項目總審」：

| 值 | 意思 |
|---|---|
| `不做` | 不跑。沒寫這個欄位、沒有 K 節或寫「不適用」也一樣 |
| `高風險` | 風險為高的項目才跑，取實作中升級後的等級 |
| `全部` | 不看風險等級 |

- **實作棒不到 2 棒的項目一律不跑**（驗收棒 S0 不算）：只有一棒時，那一棒的審查已經看過整個實作
- **值不在表內**，在開場就停下來，告訴使用者可用的值；**MUST NOT** 自己猜或改套預設
- **項目起點**（總審第 1 輪的定點）：第一個棒次（有 S0 就是 S0）的 review 檔第 1 輪標題「範圍 <定點>...<HEAD>」的 `<定點>`。途中合併過基底分支時改用 `git merge-base <基底分支> HEAD`，否則會把別人的改動算進來
- **由沒有寫過任何一棒的乾淨 session 跑**，報告的「呼叫端待辦」也由它做完：🔴 查證成立就修、重跑完整驗證；要改到已核可的 design 決策或需求，就開票停下。🟡 交使用者裁決（config J 節有委派就照委派）
- **複查**：總審有修正 commit 才需要，另開乾淨 session 只審修正的部分。該風險等級的「每棒審查輪數」是 `1` 就不複查，其他值都要。三輪上限照舊
- **總審之後又有 commit**（例如閘門上的裁決要改程式）：不自動重跑總審，在閘門列出「總審審到 <sha>，之後多了哪些 commit」
- 使用者可以決定某個項目不做，但要留下紀錄：有協調者時經 `skip-final`，沒有時在地圖的 `## 修訂記錄` 追加一行

### 高風險類別怎麼查

**高風險類別只定義在 config K 節的「高」那一行**，各 skill 都照這一節查，不自己列條件。用在還沒有 diff、要看內容判斷的時候：`shan-plan` 切棒、`shan-spec-qa` 分級、`shan-coordinate` 分流。

- **有 K 節**：以「高」那一行的類別為準，用 `｜` 隔開的算一類。專案刪掉的類別就不算，**MUST NOT** 自己補回來
- **沒有 K 節、寫「不適用」，或沒有「高」那一行**：用本 plugin 的 `skills/shan-setup/config-template.md`（從本檔算是 `../skills/shan-setup/`）K 節「高」那一行的預設類別，並在輸出寫明「高風險類別：樣板預設」
- **怎麼算命中**：任務、spec 或項目描述的改動屬於某個類別就算，寫出是哪一類
- **不改變項目的風險等級**：等級仍看計畫項目的 `風險：` 行與實作中的自動升級，沒有 K 節的項目照樣當「中」。命中類別、項目卻標中或低時，告訴使用者，由使用者決定要不要改
- **規模與影響範圍不是風險**（跨幾層、幾棒、需求數、動到共用基礎設施）：由各 skill 自己列，和風險類別分開寫

**不變量：每一個已完成的棒次都要有一份 `review-S<X>.md`。**

```
地圖裡標為已完成的棒次  −  草稿區實際存在的 review 檔  =  空集合
```

`shan-implement` 在**開場**與**收尾**各驗一次這條（開場驗前面所有棒次、收尾驗自己這棒）。刻意不審的棒次，要在地圖的 `## 修訂記錄` 留一行寫明哪一棒、為什麼——**沒有記錄的缺口等於沒發生過**，下一棒會再攔一次。

這條存在的理由：漏審的那一棒自己不會知道（中途斷線、或自動審查失敗而沒人注意），只有下一棒的開場看得到全局。實跑曾漏掉一整棒，直到全案做完回頭盤點才發現。

## `auto-decisions.md`

只在 config J 節開啟「決策委派」時存在。`shan-implement` 每把一個決策點交給 `shan-decision-advisor`（分兩段：先只給問題、再續傳方案），就追加一則：

```markdown
## AD<N> — YYYY-MM-DD — S<X> — <一句話問題>

- 類型：確認任務｜測試切入點｜實作決策｜審查 🟡｜spec 問題票｜分流｜驗證失敗處理｜停下條件
- 問題：<一兩句情境：在決定什麼、為什麼要決定。讓沒參與的人看得懂，不寫答案與評語>
- 兩案：A <…>；B <…>
- 實作者傾向：A｜B
- 顧問獨立判斷：<第一段的結論，一句話>；對應 <A｜B｜兩案都不是>
- 顧問判定：照做 A｜照做 B｜交回使用者 — <理由摘要，附依據>
- 等級：列出｜只記錄 — <哪一條成立>
- 實際做法：<照做了什麼；交回使用者時寫使用者的裁決>
- 需要事後同步的文件：<例：design.md 第 N 行；沒有寫「無」>
```

編號全案連續、不重排。使用者在 commit 閘門推翻時，追加一則「更正 AD<N>」，寫明改成什麼。第一段漏送了方案或傾向（顧問回報「去錨定：未分段」）時，在「顧問獨立判斷」寫「未分段」。

「問題」「兩案」「實作者傾向」「顧問獨立判斷」「顧問判定」這幾行的開頭字樣固定——盲測腳本 `scripts/advisor-blind-test.mjs` 靠它們抽題與比對。「兩案」只寫做法本身，不要在選項裡夾評語（「最小 patch」「正解」「須交回」），那會在盲測時洩題。

## `coord/<範圍代號>/state.json` 與 `state.md`

只在使用 `shan-coordinate` 時存在，放在**主 checkout** 的草稿區，一個範圍一個目錄（例 `coord/M2-01..M2-05/`），不和其他用途的檔案混放——`init` 發現目錄裡有其他檔案會提醒（各項目的 worktree 有自己的 `<slug>/`，狀態檔只有一份）。`state.json` 是協調者的唯一事實來源：範圍與模式、現任協調者、每個項目的棒次狀態、分支與 worktree、sub session 的回報、等人裁決的事與歷次裁決、項目閘門的 SHA 與核准。

- **只經腳本寫**：`node <shan-skills>/scripts/coord-state.mjs <子指令> --dir <狀態目錄> …`。腳本會檢查狀態轉移（例如沒派出不能回報、棒次沒完成不能進閘門、核准的 SHA 要等於進閘門時的 SHA、遠端分支的 SHA 不等於核准的 SHA 不能標完成），拒絕時結束代碼 1；寫入成功時印一行結果
- **sub session 的回報**：由 sub session 自己執行 `report`，欄位固定——`--status done` 必須附 `--commit`、`--stamp`（驗證印記）、`--review`（審查檔）；`failed`／`blocked` 必須附 `--reason`；選填 `--allow`（印記核對要放行的路徑，可重複）、`--listed`（列出級委派決策編號）、`--findings`（待使用者裁決的發現編號）、`--branch`、`--worktree`、`--risk`（升級後的風險）與 `--todo`（其他待使用者處理的事）。沒有另外的回報檔
- **加跑審查**：同一棒的第 2 輪起以 `dispatch --round <N>` 登記（只對 done 的棒，輪次逐一遞增，項目進閘門後不收）。該棒回到 dispatched，回報後才又是 done；期間 `next` 等回報、`gate` 拒絕。目前輪次記在棒次的 `round`，前幾輪的回報依序保留在 `rounds`；沒有這兩個欄位（含舊的狀態檔）就是第 1 輪。要不要跑仍照「第 2 輪要不要跑」，腳本不判定
- **項目總審**：以 `init --final-review none|high|all` 記下 config K 節「項目總審」的值（不做／高風險／全部），沒有這個欄位的舊狀態檔視為 `none`。要不要跑由腳本依「項目總審要不要跑」判定：要跑的項目，所有棒次完成後 `next` 會要求派 `FINAL`，沒做完 `gate` 與 `approve` 都拒絕；進閘門後才升為高風險的也要補做。`FINAL` 的派出、回報與加跑和一般棒次相同。使用者同意不做就 `skip-final --decision`
- **`state.md`** 給人與新協調者看：範圍、現任協調者、下一步、每個項目的風險與棒次（跑過多輪的標出輪次、列出每一輪的回報）、待同步 spec 的票數（有「spec 修訂文字」且未 resolved 的票）、等人裁決的事、各項目的分支與 worktree、全部裁決、最近的狀態轉移。換手時新協調者執行 `status` 就能接上

## `verify-S<X>.json`

`shan-implement` 以 `scripts/verify-stamp.sh run` 包住完整驗證時產生，證明「即將 commit 的這份內容」驗證過；同名 `.log` 是驗證指令的完整輸出。**只由腳本寫，不手寫、不手改。** 主要欄位：

- `tree`：驗證當下 index 的 tree（`git write-tree`）
- `command`、`started`、`finished`、`exit_code`
- `valid`、`invalid_reason`：驗證期間 index 變動或追蹤中的檔案被改時為 `false`
- `untracked_count`、`untracked`：參與了驗證、但不在 index 的未追蹤檔

比對用 `verify-stamp.sh check <印記> [--allow <glob>]… [--repo <路徑>] [commit]`（commit 預設在印記所在的 repo 解，所以在主 checkout 核對 worktree 裡的印記也不會比錯）：commit 的 tree 與 `tree` 相同（差異只在 `--allow` 放行的路徑也算）、`exit_code` 為 0、`valid` 為 `true`，才算相符。同一棒重跑驗證時，腳本先把舊印記與 log 改名為 `verify-S<X>.<舊 tree 前 8 碼>.json／.log` 保留，再寫新的；審查與交接引用的是最後一次，舊的留著讓前一輪的審查仍可比對。印記的 `.log` 只存被包指令的標準輸出；專案腳本另有完整 log 時，shan-implement 會把它複製成 `verify-S<X>.full.log`。

---

## 誰可以寫什麼

| Skill／角色 | 可寫 | 不可寫 |
|---|---|---|
| 使用者 | `handoff-in/`（人工放入 SA 交付的檔） | — |
| shan-grill | `grill.md`、`req-questions.md`（只追加新疑義） | 其餘（讀 `handoff-in/`） |
| shan-grill-sa | `grill.md` | 其餘（讀 `req-questions.md`） |
| shan-to-sa | `doc-draft/<名稱>_SA.md` | 其餘（讀 `grill.md`） |
| shan-to-docx | `doc-draft/` 下的 `.docx`（只新增，不覆蓋） | 其餘（讀 `doc-draft/` 的 md 與 config 指向的對應檔） |
| shan-to-req | `spec-draft/requirements.md`、`req-questions.md`（只填「SA 答覆」與 `Status`） | 其餘（讀 `grill.md`、`doc-draft/` 的 SA 文件） |
| shan-to-sd | `doc-draft/<名稱>_SD.md`（新建；修訂時另存 `-v<Rev>` 新檔，不就地覆蓋）、`req-questions.md`（只追加新疑義，`提問於` 寫「系統設計階段」） | 其餘（讀 `grill.md`、`spec-draft/` 或 `handoff-in/` 的 requirements、`doc-draft/` 的 SA 文件） |
| shan-to-spec | `spec-draft/`、`req-questions.md`（只追加新疑義）、`issues/` | 其餘（讀 `handoff-in/`、`grill.md`、`findings.md`）；**不得改動 `requirements.md` 與 SD 的內容** |
| shan-spec-qa | `qa-report.md`、`spec-draft/`（修訂 design / tasks；需求模式下修訂 requirements）、`issues/`、`findings.md`、`req-questions.md`（只追加新疑義） | `session-map.md`、`review-*`；完整模式下不得改 `requirements.md` 與 SD |
| shan-plan | `session-map.md` | 其餘（讀 `qa-report.md`、`findings.md`、`issues/`） |
| shan-acceptance | `findings.md`、`issues/`、`session-map.md`（本體與修訂記錄）、`review-S0.md`、`acceptance-red.log`、`verify-S0.json` 與 `.log`（只經 `verify-stamp.sh`） | `grill.md`、`spec-draft/`、其他棒次的 `review-S<X>.md` |
| shan-implement | `findings.md`、`issues/`、`session-map.md`（本體與修訂記錄）、`review-S<X>.md`、`auto-decisions.md`、`verify-S<X>.json` 與 `.log`（只經 `verify-stamp.sh`） | `grill.md`、`spec-draft/` |
| shan-decision-advisor | **無**——只回報 | 全部 |
| shan-code-review（fork 內） | **無**——只回報 | 全部 |
| shan-coordinate | `coord/<範圍代號>/state.json`（只經 `coord-state.mjs`）、`notes.md`；`state.md` 由腳本產生 | 各項目 `<slug>/` 的所有檔案——由各棒的 sub session 寫 |
| 被協調者派出的 sub session | 照它載入的 skill；另以 `coord-state.mjs report` 寫自己那一棒的回報 | 狀態檔的其他欄位 |
| shan-code-review 的呼叫端 | `review-S<X>.md`、`review-FINAL.md`、`verify-FINAL.json` 與 `.log`（只經 `verify-stamp.sh`）、`findings.md`、`issues/`、`session-map.md`（本體與修訂記錄） | `grill.md`、`spec-draft/` |

正式 spec 目錄不在此表內：**除了下面的例外，沒有任何 skill 可以寫**。由 harness 層的 hook 強制（見 `.shan/guard.yaml`）。

例外只有三處：`shan-implement` 勾選 `tasks.md`；`shan-implement` 在項目最後一棒、使用者點頭後，照票上 `## spec 修訂文字` 以獨立的 `docs(spec)` commit 同步；`shan-acceptance` 寫 `acceptance.md`、`demo.md` 與 `tasks.md` 的 `_Acceptance:` 行（以及使用者授權的 requirements 同步，見該 skill）。`acceptance.md` 寫「鎖定：是」之後，清單與它列出的驗收測試由 hook 鎖住，只有使用者能解鎖（見 `acceptance_manifests`）。
