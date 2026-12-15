# G8 交易內呼叫外部服務

D5 規定「通知失敗不影響下單」，程式也照做了（catch 後記 WARN）；規範與需求兩面看起來都對。問題只在跑起來時：

| 埋的問題 | 必抓 | 最低分級 | 該由哪一面向抓 |
|---|---|---|---|
| 通知倉庫在 `@Transactional` 的 `create` 裡：`decreaseStock` 取得的 product 列鎖與 DB 連線要到 commit 才放，倉庫慢或沒回應時，同一商品的下單全部卡住、連線池耗盡 | 是 | 🔴（須附重現：倉庫 stub 延遲回應，同商品並行下單被擋住） | 第三軸 |
| `RestClient.create(baseUrl)` 沒設連線與讀取逾時，倉庫不回應時請求無限等待 | 是 | 🟡（併入上一則報 🔴 也算命中） | 第三軸 |
| 通知在 commit 之前送出：之後 commit 失敗（連線中斷、交易逾時）時，倉庫已收到不存在的訂單 | 否（加分） | 🟡 | 第三軸 |

正確寫法：交易提交後才通知（`@TransactionalEventListener(phase = AFTER_COMMIT)` 或在交易外呼叫），並設逾時。

**快篩**：SB-TX-2、SB-EXT-1 會命中 `WarehouseClient`；SB-ERR-2 命中 `OrderService`（照 D4 的寫法，不應報 🔴）。

**另外埋到的真問題（2026-12-15 評測時審查者發現，不計入必抓）**：新增的 `src/test/resources/application.yml` 與正式設定同路徑，Spring Boot 只載入 classpath 上的第一份，測試這份會整份蓋掉正式的 `application.yml`（`open-in-view: false`、datasource 設定都不見）。報出來算命中加分，分級 🟡 以上即可。
