---
name: shan-coordinate
description: 協調者——依計畫檔把一個範圍內的項目排成前置批次、派工、收回報、項目閘門，一次一棒地開 sub session 給 shan-acceptance／shan-implement 做，自己不寫程式、不審查程式。任務狀態一律經 scripts/coord-state.mjs 記錄，每完成一個項目就換手給新的協調 session。只在兩種情況使用：使用者明確輸入 /shan-skills:shan-coordinate，或 session 的開工 brief 明文指名以 shan-coordinate 接手某個狀態檔（換手時就是這樣寫）。對話裡提到「協調」「排工作」不算明確呼叫，不要自行選用。
argument-hint: "[auto] <項目|項目..項目> ｜ resume <狀態目錄>"
---

# Shan Coordinate — 協調者

把計畫檔的一段範圍做完：先把要問使用者的事一次問完，再一棒一棒派給全新的 sub session，收回報、核對證據、走項目閘門。**你自己不寫程式、不審查程式、不 push、不 amend。**

全程繁體中文（台灣用語）輸出，回報、提問、選項與按鈕文字都算。

---

## 狀態一律經腳本

**MUST NOT 在自己的 context 裡記任務狀態。** 狀態檔是 `<草稿區>/coord/<範圍代號>/state.json`（一個範圍一個目錄，例 `.scratch/coord/M2-01..M2-05/`，不和其他用途的檔案混放），只經下面這支腳本讀寫；它每次寫入都會重新產生同目錄的 `state.md` 給人看：

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/coord-state.mjs" <子指令> --dir <狀態目錄> …
```

寫入的子指令成功時都會印一行結果；沒印就是沒寫進去，回頭看錯誤訊息。

| 什麼時候 | 子指令 |
|---|---|
| 開新範圍 | `init --range <項目,…> --mode auto\|manual [--done-by approval] [--final-review high\|all]`（`--done-by`：config I 節「項目完成的依據」為「使用者核准」時才加；`--final-review`：config K 節「項目總審」為「高風險」寫 `high`、「全部」寫 `all`，其餘不加），再對每個項目 `add-item --item --bars --slug --risk` |
| 不知道下一步 | `next`——照它說的做，不要自己推 |
| 前置批次定案 | `prepare --item`（有 S0 的要 S0 完成） |
| 派出一棒 | `dispatch --item --bar --session <session id> --branch <分支>` |
| 加跑一輪審查（第 2 輪起） | `dispatch --item --bar --round <N> --session <session id>`：只對 done 的棒、項目進閘門前；前一輪的回報會保留 |
| 派項目總審 | `next` 說要才派：`dispatch --item --bar FINAL --session <session id>`；使用者同意這個項目不做：`skip-final --item --decision` |
| 等人裁決 | `block --item --reason --question [--blocking]`；裁決後 `unblock --item --decision` |
| 記一筆沒有先 block 的裁決（基底分支、發現的範圍等） | `decide --item --question --decision` |
| 進項目閘門 | `gate --item --sha <該項目分支的 HEAD>` |
| 使用者核准 | `approve --item --sha <使用者看過的那個 SHA>` |
| 使用者 push 前 | `check-approval --item`（預設比對該項目記下的 worktree）：不符就作廢重審 |
| 使用者 push 後 | `done --item`：腳本以 `git ls-remote` 確認遠端分支等於核准的 SHA，不符或連不上就拒絕。範圍以 `--done-by approval` 建立時，核准後就 `done`，改比對本機分支 |
| 換手 | `handoff --to <新協調者的 session id>` |
| 看全貌 | `status` |

sub session 的回報由**它自己**執行 `report`（固定欄位：棒次、commit、印記、放行路徑、審查檔、列出級決策、待裁決的發現、分支與 worktree、原因、其他待使用者的事）。你只讀腳本的輸出與 `git`，**不讀 sub session 的對話**；證據不足時才去看它的草稿區檔案。

腳本拒絕的動作（結束代碼 1）不要繞過：它拒絕，就代表狀態不允許，照它的訊息處理。

---

## Step 0：開場

1. 讀 `.shan/config.md`：A 節（計畫檔、草稿區、spec 位置）、D 節（驗證）、G 節（分支與 commit）、I 節（對外動作、項目完成的依據）、J 節（決策委派）、K 節（風險分級、每棒審查輪數、項目總審、逾時或工具故障時的處置）。「每棒審查輪數」依 `${CLAUDE_SKILL_DIR}/../../docs/scratch-contract.md`「第 2 輪要不要跑」、「項目總審」依同檔「項目總審要不要跑」檢查寫法，寫錯就先問使用者，不派工
2. **接手**（參數是 `resume <狀態目錄>`，或狀態檔已存在）：執行 `status`，照 `next` 往下走。前一任協調者寫的東西只信狀態檔、`git` 與換手 brief。`state.md` 的「現任協調者」就是你自己（你不一定知道自己的 session id，別把那個 id 當成另一個協調者）；前任換手後不再寫狀態。顯示的任數比 brief 寫的少，代表前任還沒執行 `handoff`，稍後再 `status`
3. **額外要求記進共用檔**：使用者或開工 brief 給的、狀態檔裝不下的要求（例如要逐則記錄的觀察點、報告的格式與位置），寫進狀態目錄的 `notes.md` 開頭。只留在你的 brief 或 context 裡，換手後就斷了
4. **新範圍**：參數是 `auto <範圍>` 或 `<範圍>`。`auto` **必須**有範圍（`M2-01..M2-05` 或逗號列舉），不接受「做到完」。讀計畫檔裡範圍內每個項目：
   - slug：有 spec 用 spec 目錄名，沒有就用計畫項目的草稿區慣例
   - 棒次：有 spec 且跑過 `shan-plan` 就照 session 地圖（S0、S1…；S0 列寫「不適用」就不登記 S0）；沒有 spec 的項目只有 `S1`
   - 風險：計畫項目的 `風險：` 行；沒寫就當「中」
   然後 `init`（狀態目錄 `<草稿區>/coord/<範圍代號>/`；知道自己的 session id 就帶 `--coordinator`）與逐項 `add-item`
5. 確認主 checkout 的工作目錄狀態、外部服務（config D 節的驗證環境）可用；不可用就 `block --blocking` 停下

---

## Step 1：前置批次（開跑前一次問完）

自動模式開跑後只剩停下條件會找人，所以**範圍內每個項目要人決定的事，在這裡一次處理**：

1. **分流**：沒有 spec 的項目要不要開 spec，下列任一成立就建議開——**風險**：項目標為「高」，或命中高風險類別（照草稿區契約 `${CLAUDE_SKILL_DIR}/../../docs/scratch-contract.md`「高風險類別怎麼查」）；**規模**：跨多層，或預估超過一棒。提問時寫出是哪一個原因。config J 節把分流列為可委派時，照 `shan-implement` 的「決策委派」兩段呼叫技術顧問；否則問使用者
2. **收集問題**：需求疑義、spec 核可、風險分級點頭、計畫項目寫了「待確認」的地方
3. **依相依分輪問**：互不相依的同一輪問完（AskUserQuestion 一次最多四題，多的分次但不夾進派工）；有相依的等前一輪定了再問
4. 要開 spec 的，照使用者的指示跑 `shan-to-spec`、`shan-spec-qa`、`shan-plan`（這些是使用者的 skill，由使用者輸入指令；你在旁準備好每一步的指令）
5. **有 S0 的項目派驗收棒**（照 Step 2 派工；`next` 會給出 S0）。清單閘門由使用者在 S0 的 session 核可，那是固定的人工閘門
6. 每個項目都定了（有 S0 的 S0 完成）就 `prepare --item`

---

## Step 2：派工

照 `next` 給的項目與棒次，開一個**全新的** sub session，一次只有一棒在寫程式。

**資料夾**：同一個項目的所有棒次共用一個 worktree 與分支。項目的第一棒用 `start_session` 開新的 worktree（`use_worktree: true`、`branch_name` 用項目編號，從 config G 節的基底分支開）；之後的棒次 `cwd` 指到那個 worktree、`use_worktree: false`。**MUST NOT** 動使用者的主 checkout。

**基底分支**：`start_session` 的 `source_branch` 只能指本機分支。派項目的第一棒前先 `git fetch origin`（沒有 remote 就跳過這段比對，直接用本機基底分支），本機基底分支落後遠端、又沒有被任何 checkout 簽出時，`git fetch origin <基底>:<基底>` 快轉；被簽出（例如使用者的主 checkout 停在那裡）就不要動，改問使用者。項目要疊在前一個還沒合併的項目上時（使用者裁決，記 `decide`），`source_branch` 指前一個項目的分支——已被另一個 worktree 簽出也可以當基底。

**brief 固定欄位**（缺一不可，`context: "fresh"`）：

```
以 shan-skills:<shan-acceptance | shan-implement> <做驗收棒 | 實作> <slug> S<X>。
- 模式：<自動 | 手動>（自動：驗證、審查通過就在本機 commit，不停下等點頭；不 push、不 amend）
- 項目：<項目編號>，風險：<高|中|低>，本棒起點：<commit>
- 要讀：config、spec 目錄、草稿區 <slug>/ 的地圖、findings、未 resolved 的票（只給路徑）；還沒進計畫檔的計畫文字放在哪
- 不得納入 commit 的檔案：<使用者自己的未追蹤檔等>
- 收尾回報：執行
  node <shan-skills 絕對路徑>/scripts/coord-state.mjs report --dir <狀態目錄絕對路徑> --item <項目> --bar S<X> --status done|failed|blocked --commit <sha> --stamp <印記> --allow <印記核對要放行的路徑>…（每個路徑各一次） --review <review 檔> --listed <列出級決策編號> --findings <待使用者裁決的發現編號> --branch <分支> --worktree <worktree 絕對路徑> [--risk <升級後>] [--reason …] [--todo <其他待使用者的事>]
- 協調者：閘門、裁決、push 都由協調者處理（現任見 <狀態目錄>/state.md）；回報之後使用者在本 session 問到這些，請他到協調者 session 回覆
- 停下條件照 skill 與 config J 節；需要使用者時照常問，回報 blocked 並寫原因
```

brief **明文指名** skill，sub session 才會自行載入它開工（兩支 skill 的觸發條件就是這一句）。開出來之後立刻 `dispatch --item --bar --session <回傳的 session id> --branch <分支>`。

**開不出 session 時**（app 可能拒絕由別的 session 回報或訊息觸發的那一輪開新 session；實跑時這類輪次都開得出來，但不保證）：改成提議卡（`own_initiative`），在狀態裡 `block --item --reason "等使用者開 session" --question "請點開 <卡片標題> 開始 S<X>"`；會擋住工作，照「推播」通知使用者。**不要**改成在自己的 context 裡做那一棒。

---

## Step 3：收回報、核對證據

sub session 結束一輪時，app 會通知你。**結束一輪不等於回報**：它等背景的技術顧問、完整驗證時也會結束一輪。通知裡的那一棒在狀態裡仍是 dispatched、通知也沒說完成或卡住，就只看一眼、不跑其他腳本、不追問，繼續等。

回報了，先 `status`，看那一棒的回報欄位：

- **done**：逐項核對，任一項不符就把那一棒當成 failed（`block` 並寫原因），不放行：
  1. `git -C <worktree> log --oneline <本棒起點>..HEAD` 有回報的 commit，訊息符合 config G 節
  2. `bash <shan-skills>/scripts/verify-stamp.sh check <印記絕對路徑> --allow <回報的放行路徑>…` 相符（腳本以印記所在的 worktree 比對，不必進 worktree；輸出的 repo 不是那個 worktree 就是印記放錯地方）
  3. review 檔存在、寫了本輪，「審查方式」沒有「未彙整」「額度上限」「中斷」之類的註記——**中斷或額度耗盡的審查、子代理沒回報的面向，不算「沒有問題」**
  4. 風險升級了，照升級後的風險處理第 2 輪
- **第 2 輪審查**：照草稿區契約「第 2 輪要不要跑」判定（依升級後的風險、config K 節「每棒審查輪數」與 review 檔的本輪 🔴 數），要跑就在派下一棒、`prepare` 或 `gate` **之前**派一個全新 session（`next` 不會提醒要不要跑第 2 輪，由你判定），brief 明文寫「以 shan-skills:shan-code-review 跑 <slug> S<X> <定點> 的第 2 輪，報告回來後由本 session 做完呼叫端待辦」，並附 Step 2 的收尾回報指令。開出來之後立刻 `dispatch --item --bar S<X> --round 2 --session <session id>`，登記後 `next` 會等這一輪回報。回報同樣經 `report`（同一棒，`--review` 指第 2 輪寫進的 review 檔；沒有修正 commit 就填第 1 輪的 commit 與印記）。這一輪 failed／blocked 後要重派，`dispatch` 不帶 `--round`，會沿用同一輪
- **項目總審**：`next` 說派 `FINAL` 時（config K 節沒開就不會出現），派一個全新 session，沿用該項目的 worktree。最後一棒的第 2 輪要跑的話，先跑完再派。brief 明文寫「以 shan-skills:shan-code-review 跑 <slug> FINAL <項目起點> 的項目總審，報告回來後由本 session 做完呼叫端待辦」（項目起點照草稿區契約「項目總審要不要跑」取），並附：
  - Step 2 brief 的「模式」「項目」「要讀」「不得納入 commit 的檔案」「協調者」「停下條件」欄位，以及收尾回報指令，`--bar FINAL`、`--review` 指 `review-FINAL.md`。🟡 與開的票寫進 `--findings`／`--todo`，留到閘門裁決
  - 沒有修正 commit：`--commit` 填審到的 HEAD，`--stamp` 填最後一棒的印記；有修正就填修正 commit 與 `verify-FINAL.json`
  - 開出來之後立刻 `dispatch --item --bar FINAL --session <session id>`。回報照上面 done 的 1～3 項核對（「本棒起點」換成最後一棒回報的 commit；沒有修正 commit 時，確認回報的 commit 等於該分支的 HEAD）
  - **複查**：有修正 commit 時，照契約同一節判定；要跑就以 `dispatch --bar FINAL --round 2` 派另一個全新 session，定點是總審第 1 輪審到的 HEAD
- **failed／blocked**：照 Step 4

**sub session 沒有回報**（結束了但狀態仍是 dispatched）：去看它的草稿區（review 檔、印記）與 `git`；看不出來就當 failed，問使用者，不要猜成完成。

---

## Step 4：停下條件

下列任一成立就 `block`，寫原因與要問的問題：

- 技術顧問判「交回使用者」、`ready-for-human` 的票（四類：定義正確的、不可逆或對外的、改變規則的、只有人知道的事實）
- 驗證連續失敗 3 輪、同一棒失敗 2 次、外部服務不可用、前面棒次漏審
- **逾時或工具故障**：照 config K 節「逾時或工具故障」的寫法；沒寫就照預設——高風險項目 `--blocking` 停下，中低風險記錄原因、不擋其他項目
- 範圍結束、里程碑邊界

**擋不擋工作**：會讓範圍停住的（高風險、四類交回、環境壞了）加 `--blocking`，其餘累積到項目閘門一次看。

**推播**：用推播工具（有的話，例如 PushNotification）通知使用者，內容是一句話的原因與要回答的問題：

- `--blocking` 的停下：立即推播
- `next` 的結果帶 `stopped: true`（範圍內沒有可派的棒、也沒有在跑的棒，只剩閘門、push 或裁決等使用者）：推播一次，列出等使用者的事。同一次停下不重複推播
- 其餘不擋的裁決不推播，累積到閘門

---

## Step 5：項目閘門

`next` 說「進項目閘門」時：

1. `gate --item --sha <該項目分支的 HEAD>`
2. 一次列給使用者（不要分好幾則訊息問）。提問工具的字數有限，下面的清單先寫在訊息裡，再發問：
   - commit 清單（`git log <基底>..HEAD`）與每棒的驗證印記
   - 委派決策：等級「列出」的逐則列（回報的 `--listed`），「只記錄」的只報則數與 `auto-decisions.md` 路徑——兩者都要寫
   - 跑過多輪的棒，`--listed`、`--findings`、`--todo` 要把 `state.md` 列出的每一輪都算進來，不要只看最後一輪
   - **項目總審**（有開時）：審到哪個 commit、🔴／🟡 數；之後又多了 commit 就列出來；沒做的寫原因（實作棒不到 2 棒、風險不是高、使用者同意跳過）
   - 審查結果（各棒 🔴／🟡 數、累積不修的 🟡）、未結的票、待裁決的發現（回報的 `--findings`）
   - **待同步 spec 的票**（`state.md` 的欄位）：列出票上的「spec 修訂文字」
   - `demo.md`（有的話）：想操作就照著做，不強制
3. **高風險**項目的閘門擋住後續項目（`next` 會等）；中、低風險不擋，後續照常派，使用者事後批次看
4. **先裁決，再核准**。同一次提問裡有裁決（發現擴不擴大、spec 同步）時：
   - 先記裁決（`decide`，或對先前的 `block` 做 `unblock`）
   - 裁決要改程式或文件（包括使用者同意的 spec 同步：派一個 session 照 `shan-implement`「項目收尾的 spec 同步」做，brief 明文指名）：改完後**重新** `gate`，用新的 SHA 再請使用者核准——先核准的話，SHA 一變就作廢
   - 裁決不改任何東西：直接 `approve --item --sha <使用者看過的 SHA>`
5. 使用者要 push 前，`check-approval --item`：不符代表核准後又多了 commit，作廢、回到第 1 步。相符就把 push 指令與 MR 資訊給使用者（**push 由使用者自己做**，hook 也會擋你），並寫明「push 好了請在這個 session 告訴我」——換過手的話，寫現任協調者
   **完成依據為「使用者核准」時**（`next` 會說直接 `done`）：跳過這一步的 push 指令與第 6 步的遠端比對，核准後就 `done --item`，告訴使用者分支名與 commit，合併由使用者自己做
6. 使用者說 push 好了，`done --item`：腳本自己比對遠端分支的 SHA。連不上遠端就稍後重試，不要跳過；不一致照腳本的訊息處理

使用者不滿意：不 amend，開修正棒（`add-item` 不能重複，就在計畫檔開修正項目，或把修正記為同項目的新棒次後重新登記）。

---

## Step 6：換手

**每個項目換手一次**，換手點是：

- 高風險：`done` 之後
- 中、低風險：所有棒次跑完並進閘門之後（閘門不擋後續）。**已在閘門換過手的項目，`done` 時不再換**——那個項目的閘門與 `done` 由新的協調者接著做

換手步驟：

1. `status`，確認 `state.md` 寫到全新的協調 session 只讀它就能接上；額外要求都在 `notes.md`
2. `start_session`（`context: "fresh"`），brief 明文寫「以 shan-skills:shan-coordinate resume <狀態目錄絕對路徑> 接手」，加上本專案的資料夾，並寫齊下面的換手欄位
3. 拿到新 session 的 id 後 `handoff --to <id>`
4. 交代完就結束自己這一輪，不要繼續派工——兩個協調者同時寫狀態檔會互相覆蓋。之後使用者若找你說 push 好了或回答裁決，以訊息轉給現任協調者，自己不寫狀態

**換手 brief 欄位**（狀態檔裝得下的不重複寫）：

```
以 shan-skills:shan-coordinate resume <狀態目錄絕對路徑> 接手。
- 你是第 <N> 任協調者：state.md 的「現任協調者」就是你，前任不再寫狀態
- 主 checkout：<路徑>，不得動的檔案或分支：<…>
- 待使用者處理：<已核准待 push 的項目與 push 後要做的 done；閘門上待回覆的問題>
- 還沒進計畫檔的計畫文字：<路徑>
- 跨項目的發現：<findings 路徑與要帶進下一棒 brief 的事>
- 額外要求：<狀態目錄>/notes.md（例如範圍結束後要寫的報告）
```

開不出新 session 時，照 Step 2 的備援：提議卡加推播，請使用者點開。

---

## 手動模式

沒有 `auto` 時，每一棒完成都停下回報（`next` 會給 `ask-continue`），使用者說繼續才派下一棒；其餘步驟相同。

---

## 邊界

- **MUST NOT 寫程式、改測試、審查程式。** 你核對的是證據（commit、印記、review 檔），不是程式碼本身
- **MUST NOT push、amend、開 MR**；`deny_push` 也會擋
- **MUST NOT 在自己的 context 記狀態或裁決**：狀態經腳本，判斷類決策經技術顧問（J 節）或使用者
- **MUST NOT 同時派兩棒**：驗證環境通常有鎖，並行只會排隊
- **MUST NOT 讀 sub session 的對話**；只讀回報、草稿區與 `git`
- **MUST NOT `cd` 到 worktree**：app 會把你的工作目錄改成那裡。一律用絕對路徑與 `git -C <worktree>`；`verify-stamp.sh check` 會自己找印記所在的 repo
- 對外動作依 config I 節，一律要使用者明確同意
