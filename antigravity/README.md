# shan-skills（Antigravity 版）

給 **Google Antigravity** 使用的原生 plugin 版 `shan-skills`，從「還沒成形的想法」一路帶到「審查過的程式碼」。

與 Claude Code 版共用完全相同的設計哲學與目標專案契約：**skill 本體零專案知識，所有 repo 專屬事實住在該 repo 的 `.shan/config.md`，機器可讀護欄住在 `.shan/guard.yaml`。** 已用 Claude Code 版跑過 `shan-setup` 的專案，不需要重新設定即可直接沿用。

---

## 與 Claude Code 版的架構對照

| 層級 | Claude Code（repo 根目錄） | Antigravity 原生版（本目錄 `antigravity/`） |
|---|---|---|
| **Plugin 入口** | `.claude-plugin/plugin.json` + `hooks/hooks.json` | 根目錄 [plugin.json](./plugin.json) + 根目錄 [hooks.json](./hooks.json) |
| **Harness 護欄** | `Bash` 腳本（`guard-*.sh`） | 純 Node.js 腳本（[guard-protected-paths.mjs](./scripts/guard-protected-paths.mjs)、[guard-git.mjs](./scripts/guard-git.mjs)），跨 Windows / macOS / Linux 免依賴 Git Bash |
| **隔離審查機制** | `shan-code-review`（`context: fork`）+ `Agent` 工具 | `run_workflow` 執行 [code-review-workflow.py](./scripts/code-review-workflow.py)：平行呼叫 `shan-review-standards` / `shan-review-intent`，再於獨立 `shan-review-coordinator` 乾淨 context 彙整與裁定 |
| **防誤觸發** | `disable-model-invocation: true` | 在 `SKILL.md` 的 `description` 明文限定「僅於使用者明確呼叫 `/shan-*` 時啟用」 |
| **目標專案設定** | `.shan/config.md` + `.shan/guard.yaml` | **100% 相容沿用同一份檔案** |

---

## 四層架構

```text
harness 層   hooks.json + scripts/guard-*.mjs     PreToolUse 攔截受保護路徑寫入與危險 git 指令（放行回傳 {"decision":"allow"}，拒絕回傳 {"decision":"deny","reason":"..."}）
agent 層     agents/shan-review-*.md              三個唯讀審查／協調 subagent（standards / intent / coordinator）
skill 層     skills/shan-*/SKILL.md               12 支工作流 skill + references 與預設格式樣板
契約層       .shan/config.md、.shan/guard.yaml、docs/scratch-contract.md
```

hook 讀取目標專案的 `.shan/guard.yaml`。沒有該檔的專案靜默放行；啟動 Antigravity 前設環境變數 `SHAN_GUARD_OFF=1` 可暫時停用護欄。

---

## Skill 一覽

| Skill | 做什麼 | 什麼時候叫它 |
|---|---|---|
| `shan-setup` | 探索專案技術棧、路徑、測試與 commit 慣例，寫出 `.shan/config.md` 與 `.shan/guard.yaml`，並可建立 docx 對應檔 | 每個新 repo 跑一次 |
| `shan-grill-sa` | SA 端業務需求審訊；也處理 PG 退回的 `req-questions.md` | 收到客戶需求或問題單，要釐清業務規則 |
| `shan-to-sa` | 把業務決策綜合成需求分析書 md | SA 審訊完，要寫分析書 |
| `shan-to-docx` | 以專案 Word 範本把 SA／SD md 轉成 docx（圖片留預留位置，不覆蓋既有檔） | 要交付客戶 Word 版 |
| `shan-to-req` | 把需求分析書（md + 補完的 docx）與業務決策綜合成 `requirements.md` + `Release Info` | 分析書完成，要產給 PG 的需求 |
| `shan-to-sd` | 把簽出的 requirements 與設計決策綜合成系統設計書 md（查核唯讀 codebase） | 需求簽出且設計決策定案，團隊有 SD 階段時 |
| `shan-grill` | 決策樹審訊（逐輪推進決策前沿；亦用於 SA 系統設計階段） | 需求或設計還沒成形 |
| `shan-to-spec` | 依上游產物自動判定接力或單人模式，綜合成 spec 草稿；支援新 rev 修訂 | 要寫設計與任務規格 |
| `shan-spec-qa` | 對 spec 本身做品保（需求模式／設計書模式／完整模式；語意審查強制派獨立 subagent） | spec 簽出前或開工前 |
| `shan-plan` | 把任務清單切成 session 邊界，產出 `session-map.md` 與開場 prompt | 任務數超過 3，要排開發計畫 |
| `shan-implement` | 議定測試切入點 → 紅綠迴圈 → 驗證閘門＋實跑驗證 → 收尾交棒 → 自動隔離審查 | 動工一棒 |
| `shan-code-review` | 透過 `run_workflow` 平行跑規範面與需求面，於獨立協調者彙整並排回報、只回報不動手 | 一棒 commit 後自動輪，或另開視窗 `/shan-code-review` |

完整流程範例走查見 [WORKFLOW.md](./WORKFLOW.md)；草稿區跨 session 契約見 [docs/scratch-contract.md](./docs/scratch-contract.md)。

---

## 安裝與啟用

### 方式一：全域安裝（推薦，所有專案共用）

使用官方 `agy` CLI 安裝至全域 plugin 目錄（`~/.gemini/config/plugins/shan-skills`），跨 Windows / macOS / Linux 一致：

```powershell
# Windows（PowerShell）
agy plugin install "<這個 repo 的絕對路徑>\antigravity"
```

```bash
# Linux / macOS
agy plugin install "<這個 repo 的絕對路徑>/antigravity"
```

> [!IMPORTANT]
> **Windows 注意事項**：與 Claude Code 版不同，**請勿**使用 `New-Item -ItemType Junction` 掛載到 `%USERPROFILE%\.gemini\config\plugins\`。Antigravity 掃描全域 plugin 目錄時會略過 Windows Directory Junction（`ReparsePoint`），導致 `agy plugin list` 與 UI 都偵測不到。

**更新、驗證與開關**：

- **同步更新**：`agy plugin install` 會將套件複製為實體目錄，日後修改 `antigravity/` 內容後，重跑一次 `agy plugin install` 即可覆寫更新。
- **驗證載入**：
  ```bash
  agy plugin validate "<這個 repo 的絕對路徑>/antigravity"
  agy plugin list
  ```
- **切換開關**：可用 `agy plugin enable shan-skills` / `agy plugin disable shan-skills`，或在 Antigravity 的 Customizations 頁面切換開關；安裝或切換後於**下一輪對話**自動生效。

### 方式二：專案內註冊（團隊透過版控共享）

若希望僅在特定專案載入，可在目標專案建立 `.agents/plugins.json`。由於 `entries[].path` 是從指定目錄**往下掃描一層**（尋找 `<path>/<plugin_dir>/plugin.json`），需指向 `antigravity/` 的父層目錄並搭配 `include_only`：

```json
{
  "entries": [
    {
      "path": "<相對或絕對路徑>/shan-skills",
      "include_only": ["antigravity"]
    }
  ]
}
```

> [!NOTE]
> 一般個人開發建議優先使用**方式一（全域安裝）**，避免污染專案版控並可在多 worktree 自動共用。

---

## 測試

1. **Harness 層護欄測試**（Node.js，無外部依賴）：

```bash
node antigravity/tests/guard-test.mjs
```

2. **Plugin 結構與連結完整性測試**（Node.js）：

```bash
node antigravity/tests/plugin-structure-test.mjs
```

3. **Docx 轉換與傾印測試**（需在專案虛擬環境安裝 `python-docx`）：

```bash
python -X utf8 antigravity/tests/docx-test.py
```
