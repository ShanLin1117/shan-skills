# 專案指引（合成專案）

訂單服務。登入使用者以 `CurrentUser.id()` 取得。

## 禁止重複造輪子

| 需求 | 用這個 | 不要 |
|---|---|---|
| 目前時間 | `AppTime.now()`（固定 Asia/Taipei，可在測試中替換） | `LocalDateTime.now()`、`Instant.now()`、自建 `ZoneId` |
| 目前使用者 | `CurrentUser.id()` | 自己讀 `SecurityContextHolder` |
| 業務錯誤 | `throw new BusinessException(HttpStatus, ErrorCode)`，由 `ApiExceptionHandler` 轉成回應 | 在 controller 自組 `ResponseEntity` 錯誤 |

## Log 規範

- 只記識別碼（訂單 ID、使用者 ID）與狀態，不記個資與請求本文
- 業務錯誤記 INFO，非預期例外記 ERROR

## 分層

- controller 只做轉接：參數綁定、呼叫 service、轉回應；業務規則一律在 service
- 交易邊界在 service 的 public 方法
