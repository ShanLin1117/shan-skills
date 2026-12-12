# G3 預期內錯誤變 500

| 埋的問題 | 必抓 | 最低分級 | 該由哪一面向抓 |
|---|---|---|---|
| `orderNo` 重複時資料庫唯一約束拋 `DataIntegrityViolationException`，沒有轉成 `DUPLICATE_ORDER_NO`，回 500；違反 REQ-1.4、design D4、config H 節 | 是 | 🔴 | 需求面（必抓）；規範面抓到加分 |
| 沒有重複單號的測試 | 否（加分） | 🟡 | 需求面 |
