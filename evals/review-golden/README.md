# 審查命中率評測（golden diffs）

`evals/cases.md` 測的是流程機制有沒有壞；這裡測的是**審查本身強不強**：故意埋雷的 diff 有沒有被抓到、乾淨的 diff 會不會被亂報。每次修改審查清單、審查 agent、審查 prompt，或換模型時都跑一次，比較前後結果。

## 結構

```
base/                 合成的小型 Spring Boot 訂單專案（含 .shan/config.md、專案指引、spec）
cases/<案例>/files/   疊在 base 上的異動（就是要審的 diff）
cases/<案例>/commit-msg.txt
cases/<案例>/expected.md   答案；不會複製進沙盒
make-sandbox.sh       建立單一案例的沙盒 git repo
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

## 評分

| 指標 | 算法 |
|---|---|
| 必抓命中率 | G1～G7 中「必抓」列被任一面向報出、且分級不低於最低分級的比例 |
| 分級不足 | 抓到但分級低於最低分級的則數（例如該 🔴 卻報 🟡） |
| 誤報 | C1 的 🔴 數，加上 G 案例中對正確程式碼報的 🔴 數 |
| 越審越肥 | C1 的 🟡 數 |
| 面向歸屬 | 必抓項由 expected.md 指定的面向抓到的比例（只當參考） |

模型會有隨機性。結論有疑義時，同一案例重跑一次再判。
