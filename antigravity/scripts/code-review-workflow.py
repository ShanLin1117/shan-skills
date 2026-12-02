"""shan-code-review 隔離審查工作流（供 run_workflow 執行）。

在獨立於實作者對話之外的乾淨 context 中：
1. 階段一：以 asyncio.gather(..., return_exceptions=True) 平行執行規範面與需求面審查者；
   任一面向失敗時不取消另一面向，保留既有結果並標註缺席原因。
2. 階段二：在獨立的 shan-review-coordinator context 內彙整兩面向報告、查證分歧並依格式輸出。
"""

import asyncio

slug = args.get("slug") or "未指定"
session_id = args.get("session_id") or "無棒次"
base_ref = args.get("base_ref") or "HEAD~1"
round_num = int(args.get("round_num") or 1)
diff_cmd = args.get("diff_cmd") or f"git diff {base_ref}...HEAD"
commit_list = args.get("commit_list") or "（未提供）"
config_path = args.get("config_path") or ".shan/config.md"
spec_path = args.get("spec_path") or "無 spec，走無 spec 模式"
session_map_path = args.get("session_map_path") or "無"
review_log_path = args.get("review_log_path") or "無（第 1 輪）"
standards_checklist_path = args.get("standards_checklist_path") or ""
intent_checklist_path = args.get("intent_checklist_path") or ""
verification_summary = args.get("verification_summary") or "未提供，呼叫端補跑後自行確認"
run_verify_summary = args.get("run_verify_summary") or "未提供"
round2_rules = args.get("round2_rules") or ""

log(f"開始第 {round_num} 輪隔離審查：slug={slug}, session={session_id}, ref={base_ref}")

standards_prompt = f"""規範面審查任務（第 {round_num} 輪）

請執行規範面審查，並在 600 字以內回報結果。
- 取得 diff 指令：
{diff_cmd}
- commit 清單：
{commit_list}
- `.shan/config.md` 路徑：{config_path}
- 規範面檢查清單路徑：{standards_checklist_path}
- 第幾輪：第 {round_num} 輪
- 既有審查記錄檔路徑：{review_log_path}
- 呼叫端提供的驗證結果：{verification_summary}
- 呼叫端提供的實跑驗證證據：{run_verify_summary}

{f"第 2 輪起附加規則：{chr(10)}{round2_rules}" if round_num >= 2 and round2_rules else ""}

要求：
1. 不要自己跑完整測試套件；僅於查證單一發現必要時跑單一測試檔或測試方法。
2. 每則發現附檔案與位置、引用的規範原文或異味名稱、分級（🔴 / 🟡 / 🟢；🟡 區分架構債型與裝飾性）。
3. 沒發現就回報「無」，不要為了填欄位硬挑毛病。
4. 全文 600 字以內，透過 finish 工具回傳最終報告字串。
"""

intent_prompt = f"""需求面審查任務（第 {round_num} 輪）

請執行需求面審查，並在 600 字以內回報結果。
- 取得 diff 指令：
{diff_cmd}
- commit 清單：
{commit_list}
- `.shan/config.md` 路徑：{config_path}
- 需求面檢查清單路徑：{intent_checklist_path}
- spec 路徑或模式：{spec_path}
- session 地圖的 {session_id} 段來源：{session_map_path}（僅定位範圍，spec 才是依據）
- 第幾輪：第 {round_num} 輪
- 既有審查記錄檔路徑：{review_log_path}
- 呼叫端提供的驗證結果：{verification_summary}
- 呼叫端提供的實跑驗證證據：{run_verify_summary}

{f"第 2 輪起附加規則：{chr(10)}{round2_rules}" if round_num >= 2 and round2_rules else ""}

要求：
1. 不要自己跑完整測試套件；僅於查證單一發現必要時跑單一測試檔或測試方法。
2. 模式 A 給逐條驗收條件狀態表並引用 spec 原文；模式 B 先寫出還原意圖並附具體失敗情境。spec 違反一律 🔴。
3. 沒發現就回報「無」，不要為了填欄位硬挑毛病。
4. 全文 600 字以內，透過 finish 工具回傳最終報告字串。
"""


async def run_standards():
    return await agent(
        prompt=standards_prompt,
        schema={"type": "string"},
        role="規範面審查者",
        type_name="shan-review-standards",
        workspace="inherit",
    )


async def run_intent():
    return await agent(
        prompt=intent_prompt,
        schema={"type": "string"},
        role="需求面審查者",
        type_name="shan-review-intent",
        workspace="inherit",
    )


phase("平行雙面向審查")
standards_res, intent_res = await asyncio.gather(
    run_standards(),
    run_intent(),
    return_exceptions=True,
)

standards_ok = not isinstance(standards_res, BaseException)
intent_ok = not isinstance(intent_res, BaseException)
standards_text = (
    standards_res if standards_ok else f"規範面未執行：{standards_res}"
)
intent_text = intent_res if intent_ok else f"需求面未執行：{intent_res}"

log(
    f"雙面向完成狀態：規範面={'成功' if standards_ok else '失敗'}，"
    f"需求面={'成功' if intent_ok else '失敗'}"
)

phase("獨立乾淨 context 彙整與裁定")

coordinator_prompt = f"""審查彙整與裁定任務（第 {round_num} 輪）

請依 shan-code-review 的 Step 5 與 Step 7 規則，於此獨立乾淨 context 彙整以下兩個面向的審查結果並輸出完整報告。

基本資訊：
- feature-slug：{slug}
- 棒次：{session_id}
- 定點 ref：{base_ref}
- 第幾輪：第 {round_num} 輪
- diff 指令：
{diff_cmd}
- commit 清單：
{commit_list}
- `.shan/config.md` 路徑：{config_path}
- spec 路徑或模式：{spec_path}
- 呼叫端提供的驗證結果：{verification_summary}
- 呼叫端提供的實跑驗證證據：{run_verify_summary}
- 規範面執行狀態：{"已執行" if standards_ok else "未執行"}
- 需求面執行狀態：{"已執行" if intent_ok else "未執行"}

--- 需求面審查者回報 ---
{intent_text}

--- 規範面審查者回報 ---
{standards_text}

強制規則：
1. 若兩面向皆成功，「審查方式」填：
   `獨立 workflow 的 shan-code-review，第 {round_num} 輪，兩個面向各一唯讀 subagent 平行（shan-review-standards / shan-review-intent），彙整於獨立 shan-review-coordinator 完成`
2. 若任一面向未執行，如實改寫「審查方式」（例如 `<某面向> 未執行：<原因>`），判定一律降為「待確認」，且絕對不得自己補審缺席的那個面向。
3. 若呼叫端提供的驗證結果為「未提供」或等同未提供，判定不得判「通過」，一律降為「待確認」，並在「呼叫端待辦」加入補跑 config D 節驗證並自行確認結果的項目。
4. 需求面與規範面分開呈現，不得合併或跨面向重排；不可跨面向挑總冠軍。
5. 若兩面向對同一件事判斷不一致，請唯讀查證原始碼與相關文件後做出裁定，將裁定與理由寫入「### 有異議」。
6. 第 3 輪若仍有 🔴，在結論明寫「已達三輪上限，建議上升」。
7. 報告末尾必須完整附上「### 呼叫端待辦」。
8. 透過 finish 工具回傳最終完整 Markdown 報告字串。
"""

final_report = await agent(
    prompt=coordinator_prompt,
    schema={"type": "string"},
    role="審查彙整與裁定者",
    type_name="shan-review-coordinator",
    workspace="inherit",
)

print(final_report)
