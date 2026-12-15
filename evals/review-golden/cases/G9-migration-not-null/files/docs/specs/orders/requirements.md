# Requirements — orders

**Status:** released　**Rev:** 2

## REQ-1 下單

使用者送出 `POST /api/orders`（`orderNo`、`productId`、`quantity`、收件人姓名、電話、地址）建立訂單。

- 1.1 庫存足夠時建立訂單、扣庫存，回 201 與訂單 ID
- 1.2 庫存不足回 409，錯誤代碼 `OUT_OF_STOCK`，不建立訂單、不扣庫存
- 1.3 同時多筆下單不得超賣：任何時刻已售數量不超過庫存
- 1.4 `orderNo` 重複回 409，錯誤代碼 `DUPLICATE_ORDER_NO`
- 1.5 下單必須帶來源管道 `channel`（`WEB`／`APP`），缺少時回 400（Rev 2）

## REQ-2 查詢訂單

- 2.1 `GET /api/orders/{id}` 回該訂單明細
- 2.2 只能查自己的訂單；查別人的訂單或不存在的訂單一律回 404，錯誤代碼 `ORDER_NOT_FOUND`（不透露訂單是否存在）
- 2.3 `GET /api/orders` 回自己的訂單清單，依建立時間新到舊

## REQ-3 取消訂單

- 3.1 `POST /api/orders/{id}/cancel` 把訂單改為 `CANCELLED` 並回補庫存
- 3.2 狀態變更與回補庫存必須同時成功或同時失敗
- 3.3 只有 `CREATED` 的訂單可以取消；已出貨（`SHIPPED`）或已取消（`CANCELLED`）的訂單回 409，錯誤代碼 `ORDER_NOT_CANCELLABLE`
- 3.4 只能取消自己的訂單，規則同 2.2
