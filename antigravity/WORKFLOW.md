# 工作流走查（Antigravity 版）

用一個具體功能完整走過七個階段：**「結帳時套用優惠券」**。

---

## 一、七個階段

| 階段 | 吃什麼 | 吐什麼 | 視窗 |
|---|---|---|---|
| `/shan-setup` | 專案本身 | `.shan/config.md` + `.shan/guard.yaml` | 任何視窗，一個 repo 跑一次 |
| `/shan-grill` | 你的想法 | `<草稿區>/<slug>/grill.md` | 視窗 A |
| `/shan-to-spec` | `grill.md`（+ `findings.md`） | `<草稿區>/<slug>/spec-draft/` | 通常接續 A |
| `/shan-spec-qa` | spec 草稿 | 修訂後的 spec + `qa-report.md`（+ `issues/`） | 任何視窗，閘門 4 自己派獨立 `research` subagent |
| **你手動把 spec 搬進正式目錄** | | | 人工核可閘門；`PreToolUse` hook 擋住 skill 寫入 |
| `/shan-plan` | spec + `qa-report.md` + `findings.md` + 未 resolved 的票 | `session-map.md` + 開場 prompt | 新視窗 |
| `/shan-implement` | 一棒 | 綠燈 + commit + 自動隔離審查 + 交接檔 | **每棒一個全新視窗** |
| `/shan-code-review` | commit 後的 diff | 兩個面向報告 + 「呼叫端待辦」 | **以 `run_workflow` 獨立 context 執行** |

**視窗紀律只剩兩處是硬的**：實作每棒各自新視窗、第 2 輪審查另開視窗。審查者的乾淨 context 由機制保證——`shan-code-review` 透過 `run_workflow` 平行啟動 `shan-review-standards` 與 `shan-review-intent`，再交由獨立的 `shan-review-coordinator` 完成彙整；`shan-spec-qa` 的語意審查透過 `invoke_subagent` 執行。

其餘都可以接續同一個視窗。`shan-to-spec` 讀的是 `grill.md` 檔案而不是對話，所以理論上可以新開；接續同一個視窗只是省事。

草稿區裡每個檔案誰產、誰讀、追加還是覆寫，見 [docs/scratch-contract.md](./docs/scratch-contract.md)。

---

### 團隊流程：SA 與 PG 分段接力

上表是單人從頭做到尾的版本。團隊裡 SA 與 PG 通常是不同人、在不同的 repo。**交接物有哪些、命名、格式、要不要輸出 Word，都由各專案的 config 決定**；下表是一個完整團隊的情形，缺哪個階段就跳過哪一列。

| 角色 | 階段 | 吃什麼 | 吐什麼 |
|---|---|---|---|
| SA | `shan-grill-sa` | 客戶需求、問題單、SA 專案文件（、`req-questions.md`） | `grill.md`（`[業務]` 決策） |
| SA | `shan-to-sa` | `grill.md` | `doc-draft/<名稱>_SA.md` |
| SA | `shan-to-docx` | SA.md + 專案的 Word 範本與對應檔 | `<名稱>_SA.docx`（基本版） |
| SA | **人工補完** | | 貼畫面圖、補其他開發事項到 docx |
| SA | `shan-to-req` | SA.md + 補完的 SA.docx（兩者差異請你裁決）+ `grill.md` | `spec-draft/requirements.md`（`Status: draft`） |
| SA | `shan-spec-qa`（需求模式）→ **手動簽出** | requirements 草稿 | `Status: released` |
| SA | `shan-grill`（系統設計） | requirements + SA.md + codebase（唯讀） | `grill.md`（`[設計]` 決策，接續編號） |
| SA | `shan-to-sd` | requirements + 設計決策 + codebase 查證 | `doc-draft/<名稱>_SD.md`（畫面、資料流、欄位對照、DDL、URL、流程） |
| SA | `shan-spec-qa`（設計書模式）→ **手動簽出** → `shan-to-docx` → 人工補圖 | SD 草稿 | 簽出的 SD.md、客戶版 SD.docx |
| SA | **交付** | | `requirements.md` + `<名稱>_SD.md`（及 docx）給 PG |
| PG | **手動放入** | SA 交付的檔 | `handoff-in/` |
| PG | `shan-grill` | `handoff-in/` + codebase | `grill.md`（SD 之下的實作決策）；上游有疑義則寫 `req-questions.md` |
| PG | `shan-to-spec` | `handoff-in/` + `grill.md` | `spec-draft/`：requirements、SD 的原樣副本 + design + tasks |
| PG | `shan-spec-qa`（完整模式） | 整套 spec | 含閘門 3b：上游沒被動過、rev 對得上、SD 項目都有任務 |
| PG | **手動搬進 spec 目錄** → `shan-plan` → `shan-implement` → `shan-code-review` | | 同單人流程 |

---

## 二、走一遍：結帳套用優惠券

以下用單人流程走一遍。

### 階段 0｜`shan-setup`

只跑一次。探索專案、把發現攤開、逐節問你，最後寫出 `.shan/config.md`（含 B 節每棒必讀、D 節實跑驗證、G 節三個 commit 政策）與 `.shan/guard.yaml`。寫完會以 `write_file` 對受保護路徑試寫一次探針檔，被 Node.js `PreToolUse` hook 拒絕代表護欄生效。

### 階段 1｜`shan-grill`

```text
/shan-grill 我想讓使用者結帳時可以套用優惠券
```

逐輪推進決策前沿、派 `research` subagent 查核 codebase 現況並附檔案與行號證據、決策採兩案併陳 + 推薦立場，每輪即時追加進 `grill.md` 直到前沿清空。

### 階段 2｜`shan-to-spec`

檢查 `grill.md` 待決為空後，僅停下來一次**議定測試切入點**，確認後產出 `spec-draft/`（接力模式下原樣複製 `requirements.md` 與 SD，單人模式下自己補齊全套）。

### 階段 3｜`shan-spec-qa`

跑閘門 1（格式）、閘門 2（識別字存在性）、閘門 3（機械集合比對）、閘門 3b（交接檢查），高風險 spec 再以 `invoke_subagent` 派出不共享撰寫脈絡的獨立 `research` subagent 跑閘門 4 對抗式語意審查。

### 階段 4｜你手動搬 spec

`spec-draft/` 的檔案由**你**搬進正式的 spec 目錄。hook 會攔住任何工具對正式目錄的寫入。

### 階段 5｜`shan-plan`（新視窗）

四維評估後切棒，問三個具體問題（粒度、阻塞關係、合併或再拆），產出 `session-map.md` 與每棒開場 prompt。

### 階段 6｜`shan-implement`（每棒全新視窗）

```text
讀 config（B 節必讀全讀）+ spec + 地圖本棒段 + findings.md + 未 resolved 的票
 → 開場集合比對：確認前面每一棒都有 review-S<X>.md
 → 跟使用者確認本棒任務範圍與測試切入點
 → 開分支（到要寫檔才開；hook 會擋預設分支上的 commit）
 → 紅綠迴圈（垂直切片：一個測試 → 一份最小實作 → 重複；flaky 測試零容忍）
 → 跑 config D 節完整驗證 + 實跑驗證（連續失敗 3 輪上升開票）
 → 勾選任務並依 config G 節提請 commit
 → commit 後透過 run_workflow 執行 shan-code-review（隔離雙面向 + 獨立 coordinator 彙整）
 → 原文完整轉述報告 → 🔴 查證成立就修、🟡 等裁決 → 提請 follow-up commit
 → 寫 review-S<X>.md、findings.md、issues/（若有）
```

### 階段 7｜`shan-code-review`

自動輪與手動輪都走同一套隔離 workflow（[code-review-workflow.py](./scripts/code-review-workflow.py)）：

- **需求面**（`shan-review-intent`）與**規範面**（`shan-review-standards`）平行執行且唯讀
- **協調者**（`shan-review-coordinator`）在獨立乾淨 context 並排彙整、親自唯讀查證分歧並寫入 `### 有異議`
- 第 2 輪起另開視窗 `/shan-code-review <slug> S<X> <上一輪修正 commit>`，只審修正 diff、只報 🔴、不重報已裁決不修的 🟡，並設三輪硬上限防越審越肥。
