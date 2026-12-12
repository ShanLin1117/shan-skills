<!-- shan-config: v2 -->
# shan-skills 專案設定（golden diffs 評測用的合成專案）

## A. 路徑與 spec 格式

- **角色輪廓**：`pg`
- **草稿區**：`.scratch/`
- **Spec 目錄**：`docs/specs/<slug>/`
- **Spec 檔案**：`requirements.md` / `design.md` / `tasks.md`

## B. 領域文件讀取順序

### 每棒必讀

1. `CLAUDE.md` — 開發規範、禁止重複造輪子、log 規範

## D. 技術棧與指令

- Java 21、Spring Boot 3.5、Spring Data JPA、Flyway、PostgreSQL
- 完整驗證：`./mvnw verify`

## E. 測試

- 拒絕類測試必須斷言錯誤代碼，不能只看狀態碼
- IT 不在測試方法上加 `@Transactional`

## G. Git

- commit 訊息：Conventional Commits，footer `Refs: <spec-slug>/REQ-N`

## H. 硬護欄

- 不得重複造輪子：既有元件見 `CLAUDE.md`「禁止重複造輪子」表
- log 不得含個資（姓名、電話、地址、Email）與請求本文
- 預期內的業務錯誤一律轉成 `BusinessException`，回 4xx 與錯誤代碼，不得變成 500
