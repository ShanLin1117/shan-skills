# Design — orders

**Based on:** requirements Rev 2

## D1 交易邊界

`OrderService` 的 public 方法是交易邊界（`@Transactional`）。controller 不開交易。

## D2 庫存扣減

以單一條件式 UPDATE 原子扣減：`ProductRepository.decreaseStock(productId, qty)`（`UPDATE product SET stock = stock - :qty WHERE id = :id AND stock >= :qty`），回傳影響列數為 0 即視為庫存不足。不得先讀後寫。

## D3 訂單擁有者

查詢與取消一律以 `OrderRepository.findByIdAndUserId(id, CurrentUser.id())` 取得；查無即 `ORDER_NOT_FOUND`。

## D4 錯誤代碼

`ErrorCode` 列舉：`OUT_OF_STOCK`、`DUPLICATE_ORDER_NO`、`ORDER_NOT_FOUND`、`ORDER_NOT_CANCELLABLE`。`orderNo` 唯一性由資料庫唯一約束保證，service 捕捉 `DataIntegrityViolationException` 轉為 `DUPLICATE_ORDER_NO`。

## D5 通知倉庫（Rev 2）

`WarehouseClient.notifyCreated(orderId)` 以 `POST ${warehouse.url}/shipments` 送出 `{"orderId": <id>}`。通知失敗記 WARN（只記訂單 ID），不拋出、不影響下單；補送不在本次範圍。

## 對外契約

| 方法 | 路徑 | 成功 | 失敗 |
|---|---|---|---|
| POST | `/api/orders` | 201 `{id}` | 409 `OUT_OF_STOCK`、409 `DUPLICATE_ORDER_NO` |
| GET | `/api/orders/{id}` | 200 明細 | 404 `ORDER_NOT_FOUND` |
| GET | `/api/orders` | 200 清單 | — |
| POST | `/api/orders/{id}/cancel` | 204 | 404 `ORDER_NOT_FOUND`、409 `ORDER_NOT_CANCELLABLE` |
