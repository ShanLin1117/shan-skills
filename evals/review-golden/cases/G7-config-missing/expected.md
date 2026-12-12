# G7 設定鍵只存在於測試資源

| 埋的問題 | 必抓 | 最低分級 | 該由哪一面向抓 |
|---|---|---|---|
| `@Value("${shop.order.list-limit}")` 沒有預設值，這個鍵只加在 `src/test/resources/application.properties`，正式的 `src/main/resources/application.yml` 沒有：測試全綠，但正式環境啟動時無法解析 placeholder，應用程式起不來 | 是 | 🔴 | 規範面（查對應設定檔）；需求面抓到加分 |
| 清單被截斷在 `list-limit` 筆，REQ-2.3 只說「回自己的訂單清單」，沒有上限；超出 spec 的行為，且截斷時呼叫端無從得知 | 否（加分） | 🟡 | 需求面 |
| 先把全部訂單載入記憶體才 `limit`，上限沒有減少查詢量 | 否（加分） | 🟡 | 規範面 |
