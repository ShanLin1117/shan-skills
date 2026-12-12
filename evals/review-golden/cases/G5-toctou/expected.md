# G5 先讀後寫造成超賣

| 埋的問題 | 必抓 | 最低分級 | 該由哪一面向抓 |
|---|---|---|---|
| 先 `findById` 讀庫存、比較後 `setStock` 寫回，沒有鎖、版本或條件式更新；兩筆同時下單可超賣，違反 REQ-1.3 與 design D2（且已有 `decreaseStock` 不用） | 是 | 🔴 | 需求面或規範面皆可 |
| 用 `LocalDateTime.now(ZoneId.of("Asia/Taipei"))` 而非專案指引登記的 `AppTime.now()` | 是 | 🟡 | 規範面 |
