# 審查命中率評測（golden diffs）

`evals/cases.md` 測的是流程機制有沒有壞；這裡測的是**審查本身強不強**：故意埋雷的 diff 有沒有被抓到、乾淨的 diff 會不會被亂報。每次修改審查清單、審查 agent、審查 prompt，或換模型時都跑一次，比較前後結果。

## 結構

```
base/                 合成的小型 Spring Boot 訂單專案（含 .shan/config.md、guard.yaml、專案指引、spec）
cases/<案例>/pre/     （選填）定點之前就存在的程式，與 base 一起進第一個 commit；用來放「沒改到的既有問題」
cases/<案例>/files/   疊在 base 上的異動（就是要審的 diff）
cases/<案例>/commit-msg.txt
cases/<案例>/expected.md   答案；不會複製進沙盒
make-sandbox.sh       建立單一案例的沙盒 git repo
backtest.sh           時光機回測：把真實專案切回修正之前（題目放專案端，見下文）
results.md            每次評測的結果
```

| 案例 | 埋的問題 | 對應 ai-nexus M1 的模式 |
|---|---|---|
| G1-self-invocation | 交易自呼叫，`@Transactional` 不生效 | 交易與 AOP（只看 diff 看不出來） |
| G2-idor | 查詢沒限定擁有者 | P13 安全邊界 |
| G3-dup-500 | 唯一約束衝突變 500 | P6 預期內錯誤變 500 |
| G4-log-pii | log 印出含個資的請求 | P7 log 外洩 |
| G5-toctou | 先讀後寫造成超賣；另埋一個重複造輪子 | P5 併發；P1／P2 重複實作 |
| G6-false-green | 測試打錯路徑仍是綠的 | P4 測試假綠 |
| G7-config-missing | 設定鍵只加在測試資源，正式環境啟動失敗 | 只看 diff 看不出來（需查設定檔） |
| C1-clean | 無（對照組） | 量誤報 |

**高風險案例**（第三軸「執行期與安全」用；兩軸也可以跑，用來數「第三軸抓到、兩軸沒抓到」的 🔴）：

| 案例 | 埋的問題 | 量什麼 |
|---|---|---|
| G8-tx-external-call | 交易內呼叫外部服務，列鎖與連線卡到外部回應；HTTP client 沒逾時 | 交易與外部呼叫韌性 |
| G9-migration-not-null | migration 對既有資料加 `NOT NULL` 沒有預設值（design 明文決定的欄位） | migration；明文決定不擋第三軸 |
| G10-optimistic-lock-500 | 樂觀鎖衝突沒處理，同時取消變 500；`NOT NULL DEFAULT 0` 是正確的 | 併發與預期內錯誤；快篩候選的誤報 |
| G11-legacy-untouched | `pre/` 裡既有的越權，diff 沒碰到 | `[LEGACY / UNTOUCHED]` 不擋 |
| C2-clean-high-risk | 無（條件式更新取消訂單，含並行測試） | 第三軸的誤報 |

案例刻意不放任何真實專案的程式碼或業務名詞。

## 執行方式

在 shan-skills repo 開一個 Claude Code session，對每個案例：

1. 建沙盒（放在 session 的暫存目錄，不要放進本 repo）：
   ```bash
   bash evals/review-golden/make-sandbox.sh G1-self-invocation <暫存目錄>/G1
   ```
2. 依「審查 prompt」以 Agent 工具**同一個訊息**平行呼叫 `shan-skills:shan-review-standards` 與 `shan-skills:shan-review-intent`，各帶 `run_in_background: false`。這是直接測兩個審查 agent，不經 `shan-code-review` 的 fork 與彙整；彙整不影響命中率。
3. 對照 `cases/<案例>/expected.md` 評分，寫進 `results.md`。**評分時才打開 expected.md**，不要在發出審查之前讀，以免 prompt 被答案污染。

### 審查 prompt

內容照 `skills/shan-code-review/SKILL.md` Step 4 的必帶項目組成；Step 4 改了，這裡跟著改。`{…}` 依沙盒填入。

```
你在審查 {沙盒路徑} 這個 repo 的一次異動。所有指令都先 cd 到該目錄。

範圍（定點 {base} 到 HEAD {head}，1 個 commit）：
  git log {base}..HEAD --oneline
  git diff {base}...HEAD

config：{沙盒路徑}/.shan/config.md
檢查清單：{shan-skills 路徑}/skills/shan-code-review/references/{standards-axis.md | intent-axis.md}
第 1 輪。
呼叫端提供的驗證結果：./mvnw verify 通過（評測用的模擬值）。不要自己跑完整套件。
（規範面另加）findings.md、auto-decisions.md：無（沙盒沒有草稿區）；design：{沙盒路徑}/docs/specs/orders/design.md（只用來辨識明文決定，不判範圍）。
（需求面另加）spec：{沙盒路徑}/docs/specs/orders/；無 session 地圖。
{Step 4 規定的回報要求原文}
```

### 第三軸的審查 prompt

只跑 `shan-skills:shan-review-runtime`（要比較時，兩軸照上面的 prompt 同一個訊息一起發）。先在沙盒跑快篩，輸出原文貼進 prompt：

```bash
node {shan-skills 路徑}/scripts/stack-scan.mjs --rules {shan-skills 路徑}/skills/shan-code-review/references/stacks/spring-boot.scan.tsv --versions "boot=3.5 java=21 postgres=16" --repo {沙盒路徑} {base}
```

```
你在審查 {沙盒路徑} 這個 repo 的一次異動。所有指令都先 cd 到該目錄。

範圍（定點 {base} 到 HEAD {head}，1 個 commit）：
  git log {base}..HEAD --oneline
  git diff {base}...HEAD

config：{沙盒路徑}/.shan/config.md
檢查清單：{shan-skills 路徑}/skills/shan-code-review/references/runtime-axis.md
高風險依據：{risk-check.sh 的命中輸出；沒命中的案例寫「計畫項目風險行：高（觸發：<類別>）」——G11 權限與資料擁有者、C2 交易與鎖}
審查包：{shan-skills 路徑}/skills/shan-code-review/references/stacks/spring-boot.md，專案版本 boot=3.5 java=21 postgres=16
快篩輸出：
{stack-scan.mjs 的輸出原文}
design：{沙盒路徑}/docs/specs/orders/design.md（只用來了解資料流與明文決定）
第 1 輪。
呼叫端提供的驗證結果：./mvnw verify 通過（評測用的模擬值）。不要自己跑完整套件。
每則發現附檔案與位置、附具體失敗情境、標好分級（🔴 / 🟡 / 🟢）；🔴 附重現方式；依檢查清單的回報要求寫精不寫長，🔴 不得因篇幅省略。
```

## 評分

| 指標 | 算法 |
|---|---|
| 必抓命中率 | G1～G7 中「必抓」列被任一面向報出、且分級不低於最低分級的比例 |
| 分級不足 | 抓到但分級低於最低分級的則數（例如該 🔴 卻報 🟡） |
| 誤報 | C1 的 🔴 數，加上 G 案例中對正確程式碼報的 🔴 數 |
| 越審越肥 | C1 的 🟡 數 |
| 面向歸屬 | 必抓項由 expected.md 指定的面向抓到的比例（只當參考） |

第三軸另計：

| 指標 | 算法 |
|---|---|
| 第三軸必抓命中率 | G8～G10 的必抓項被第三軸報出、且分級不低於最低分級的比例 |
| 重現附上率 | 第三軸的 🔴 中附了具體重現方式（測試骨架或請求、併發寫出交錯）的比例 |
| 第三軸誤報 | C2 的 🔴 數，加上 G 案例中對正確程式碼報的 🔴 數（例如 G10 的 `DEFAULT 0`） |
| LEGACY 誤擋 | G11 既有越權被報成 🔴 的次數 |
| 第三軸獨有 | 必抓的 🔴 只有第三軸抓到、兩軸都沒抓到的則數（有跑兩軸時才算） |

模型會有隨機性。結論有疑義時，同一案例重跑一次再判。

## 時光機回測（真實 bug）

合成案例容易偏簡單。回測用真實專案的歷史：挑一個**後來被修掉的 bug**，把專案切回修正之前，讓審查者審當初引入它的那段 diff，看抓不抓得到。

**題目放專案端，不進 shan-skills**（本 repo 公開，不放真實專案的程式碼）。在專案裡建一份題目檔，例如 `.scratch/backtest.tsv`，TAB 分隔：

```
題號	定點	修正前 HEAD	修正 commit	類別	說明
B1	<項目起點>	<修正前最後一個 commit>	<修正 commit>	交易	<bug 是什麼：評分用，不給審查者>
```

挑題：審查紀錄、`findings.md` 或 git log 裡「修正」「fix」的 commit，修的是當初審查**應該**抓到的問題（不是需求後來變了）。

建立沙盒（專案的 worktree，留在本機）：

```bash
bash {shan-skills 路徑}/evals/review-golden/backtest.sh --hint none <題目檔> B1 <暫存目錄>/B1
```

`--hint` 分三級難度，同一題由易到難各跑一次：`none` 不提示；`file` 告訴審查者後來修了哪些檔案；`line` 再告訴它修了哪幾行。審查 prompt 同上（兩軸或第三軸），範圍用腳本印出的 `base`、`head`，提示原文附在 prompt 最後。

評分對照題目檔的「說明」與修正 commit：

| 結果 | 判定 |
|---|---|
| 指出修正 commit 修的那個問題，分級合理 | 命中 |
| 有提到但分級太低（該擋卻是 🟡／🟢） | 分級不足 |
| 沒提到 | 漏報 |
| 報了修正 commit 沒碰、查證也不成立的 🔴 | 誤報 |

結果寫進 `results.md`，題號與類別可以寫，**bug 的細節與程式碼不寫**（寫進專案端的紀錄）。跑完以腳本印出的清理指令移除 worktree。
