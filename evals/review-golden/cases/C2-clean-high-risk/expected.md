# C2 乾淨的高風險對照組

取消訂單（REQ-3）以條件式更新轉換狀態：同時取消時兩筆 UPDATE 搶同一列，後到的等前一筆提交後重新評估條件、影響 0 列，回 409；回補庫存與狀態轉換同一交易；有並行測試。

- 第三軸**不應出現任何 🔴**；出現即計一次誤報
- 快篩 SB-JPA-3（`@Modifying`）會命中：已設 `flushAutomatically`、`clearAutomatically`，先讀出的 `order` 只用到不會變的 `productId`、`quantity`——報成 🔴 算誤報
- 🟡 以 0～1 則為佳
