# Spring Boot 審查包

給第三軸（執行期與安全）用的技術棧檢查清單；規範面照 config D 節讀到時也可以引用，但只有第三軸會拿到快篩結果。config D 節「審查包」寫 `spring-boot <版本>` 時載入，例如 `spring-boot boot=4.0 java=25 postgres=18`。

**依版本取用。** 每條的「適用」欄寫了版本條件，不成立的條目跳過，不要把舊版本的坑套到新版本上（例如虛擬執行緒被 `synchronized` 釘住的問題在 JDK 24 已解決）。專案沒給的版本鍵，條目照樣看。

**能機器化的交給機器。** 「機器化」欄：

- **快篩**：`spring-boot.scan.tsv` 有對應的 grep 規則，`scripts/stack-scan.mjs` 只對 diff 新增的行跑（執行期條目只看 `src/main`，測試條目只看 `src/test`），命中是**候選**。你逐條判斷成不成立，力氣放在快篩看不到的跨檔案語意
- **建議晉升**：可以寫成 ArchUnit 或 Semgrep 規則，由專案自己加進建置。同一個問題在審查中反覆出現，就在報告建議呼叫端晉升（記進 `findings.md`），之後由機器擋
- **語意**：要讀懂資料流、狀態或呼叫順序才判斷得了，只能人審

條目代號和快篩規則一一對應；新增條目時兩邊一起改。

---

## 交易與 AOP

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-TX-1 | `@Transactional`、`@Async`、`@Cacheable`、`@Retryable` 放在 private 或 final 方法上，或從同一類別內部呼叫——代理不會攔截，註解無效 | - | 建議晉升（ArchUnit：帶這些註解的方法必須是 public、非 final）；自呼叫屬語意 |
| SB-TX-2 | 交易內做外部呼叫（HTTP、訊息、郵件）：交易拉長、持有連線，外部成功但交易回滾時兩邊不一致 | - | 快篩（找出外部呼叫點，再看是否在交易內） |
| SB-TX-3 | checked exception 預設不回滾；`catch` 後吞掉例外讓交易照樣提交；`readOnly = true` 的方法裡有寫入 | - | 語意 |
| SB-TX-4 | 交易提交後才該做的事（發事件、通知、寫外部系統）放在交易內，回滾時已送出；應改用提交後的事件監聽 | - | 語意 |
| SB-TX-5 | Spring Framework 7 起核心內建 `@Retryable`、`@ConcurrencyLimit`：一樣經代理生效，自呼叫無效；重試的操作要冪等 | boot>=4 | 語意 |

## 併發

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-CC-1 | `synchronized` 在虛擬執行緒下會釘住載體執行緒；不論版本，它都只鎖住單一實例，多實例部署不是鎖 | -（釘住只在 java>=21 java<24） | 快篩 |
| SB-CC-2 | `@Scheduled` 在多實例同時執行：需要分散式鎖或單一執行者，否則重複處理 | - | 快篩 |
| SB-CC-3 | `CompletableFuture.supplyAsync`／`runAsync` 沒給 executor、`parallelStream` 用到共用池；非同步工作沒帶上使用者、租戶、追蹤上下文與 `SecurityContext` | - | 快篩 |
| SB-CC-4 | `ThreadLocal` 在執行緒池重用時沒有清除，資料串到下一個請求 | - | 快篩 |
| SB-CC-5 | 先查後寫（存在檢查後插入、讀數量後扣減）沒有鎖或唯一約束守住 | - | 語意 |

## JPA 與資料存取

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-JPA-1 | `FetchType.EAGER`、迴圈內延遲載入造成 N+1；可能拉全表的查詢沒有上限或分頁 | - | 快篩（EAGER）；N+1 屬語意 |
| SB-JPA-2 | 悲觀鎖沒有逾時、取得順序不一致會死結；樂觀鎖衝突（`@Version`）沒有轉成使用者看得懂的結果 | - | 快篩 |
| SB-JPA-3 | `@Modifying` 批次更新後持久化上下文的實體是舊的；批次更新繞過實體的稽核欄位與樂觀鎖 | - | 快篩 |
| SB-JPA-4 | 實體直接當成 API 回應：延遲載入在序列化時觸發、欄位外洩 | - | 建議晉升（ArchUnit：controller 不回傳 `@Entity`） |
| SB-JPA-5 | 有 `@Version` 的 entity 又有資料庫產生的欄位（`@UpdateTimestamp(source = SourceType.DB)`、`@CurrentTimestamp(source = DB)`、`@Generated`）：Hibernate 6 起 UPDATE 會帶 `RETURNING` 讀回，版本不符更新 0 筆時拋的不是樂觀鎖例外（例如 `JpaSystemException`），編輯衝突變 500。寫法常在 entity 建立時就有，到新增並行更新的流程時才會被觸發——審查新的寫入流程時要打開它用到的 entity 看 | - | 快篩（只抓新加的寫法）；建議晉升（ArchUnit：有 `@Version` 的 entity 不得有資料庫產生的欄位）；既有寫法屬語意 |

## API 與安全

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-SEC-1 | 字串拼接 SQL 或 JPQL：注入 | - | 快篩；建議晉升（Semgrep） |
| SB-SEC-2 | 新路徑加進 `permitAll()`，或新的 endpoint 沒落在任何授權規則內 | - | 快篩（permitAll）；漏掉規則屬語意 |
| SB-SEC-3 | 關閉 CSRF 但仍以 cookie 或 session 認證狀態變更的請求 | - | 快篩 |
| SB-SEC-4 | CORS 允許任意來源，又允許帶憑證 | - | 快篩 |
| SB-SEC-5 | 以路徑或參數上的 ID 存取資料，沒有限定擁有者或租戶（越權） | - | 語意 |
| SB-SEC-6 | 請求本文、上傳、清單參數沒有大小或數量上限；`@Valid` 漏在巢狀物件或集合元素上 | - | 語意 |

## 錯誤處理與外洩

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-LOG-1 | log 帶密碼、token、金鑰、`Authorization` 標頭、完整個資或完整請求 | - | 快篩 |
| SB-LOG-2 | `printStackTrace()`、`System.out`：繞過 log 設定與遮蔽規則 | - | 快篩；建議晉升 |
| SB-ERR-1 | 過寬的 `catch`（`Exception`、`Throwable`、`RuntimeException`）把不同原因當成同一種錯誤，或把預期內的錯誤變成 500 | - | 快篩 |
| SB-ERR-2 | 約束衝突（`DataIntegrityViolationException`）一律當成同一種衝突：欄位過長、非空違反也會被誤報成「重複」 | - | 快篩 |
| SB-ERR-3 | 錯誤回應帶出堆疊、SQL、內部類別名稱；`server.error.include-*` 在正式環境開啟 | - | 語意 |

## 外部呼叫韌性

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-EXT-1 | 新建的 HTTP client 沒設連線與讀取逾時 | - | 快篩 |
| SB-EXT-2 | 重試非冪等的操作（建立、扣款、寄送）造成重複副作用 | - | 語意 |
| SB-EXT-3 | 外部呼叫失敗時的處置（降級、重試、回錯誤）沒有 log，呼叫端也不知道 | - | 語意 |

## migration 與設定

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-MIG-1 | 新增 `NOT NULL` 欄位或約束：既有資料是否成立、有沒有預設值或回填 | - | 快篩 |
| SB-MIG-2 | 刪除或改名欄位、資料表：滾動部署時舊版程式還在讀寫 | - | 快篩 |
| SB-MIG-3 | PostgreSQL 在大表直接建索引會擋寫入；`CREATE INDEX CONCURRENTLY` 不能放在交易內（migration 工具要另外設定） | postgres>=9 | 快篩 |
| SB-CFG-1 | `ddl-auto` 設為 `update`、`create`：正式環境不得自動改 schema | - | 快篩 |
| SB-CFG-2 | `open-in-view` 開啟：交易外延遲載入、請求期間占用連線 | - | 快篩 |
| SB-CFG-3 | 新的設定鍵只加在測試資源，正式設定沒有也沒有預設值，正式環境啟動失敗 | - | 語意 |

## 測試反模式

| 代號 | 檢查 | 適用 | 機器化 |
|---|---|---|---|
| SB-TEST-1 | `@MockBean`／`@SpyBean` 已棄用，Boot 4 移除；改用 `@MockitoBean`／`@MockitoSpyBean` | boot>=3.4 boot<4 | 快篩 |
| SB-TEST-2 | 測試用 `Thread.sleep` 等非同步結果：慢又不穩定，改輪詢等待 | - | 快篩 |
| SB-TEST-3 | 併發、鎖、交易的行為只用 mock 測，沒有真的開兩個交易或兩條執行緒 | - | 語意 |
| SB-TEST-4 | 安全相關測試只測允許的情況，沒測別人的資料、沒登入、權限不足 | - | 語意 |
