#!/usr/bin/env bash
# PreToolUse（Edit / Write / NotebookEdit）：拒絕寫入 .shan/guard.yaml 的 protected_paths。
# allowed_paths 優先——用來替受保護目錄下的少數可寫檔開洞（例如 tasks.md 的勾選）。

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

GUARD="$(guard_file)"
[ -z "$GUARD" ] && exit 0

FILE="$(json_get tool_input.file_path)"
[ -z "$FILE" ] && FILE="$(json_get tool_input.notebook_path)"
[ -z "$FILE" ] && exit 0
FILE="${FILE//\\//}"

ROOT="$(project_root)"
REL="$FILE"
shopt -s nocasematch
case "$FILE" in
  "$ROOT"/*) REL="${FILE#"$ROOT"/}" ;;
esac

# 用 [[ == ]] 的 glob 比對：* 與 ** 都跨越 /，寧可多擋不可少擋
matches() {
  local p="$1"
  [[ "$REL" == $p ]] || [[ "$FILE" == $p ]] || [[ "$FILE" == */$p ]]
}

# 驗收鎖定（acceptance_manifests）：清單寫「鎖定：是」時，清單本身與它「## 鎖定檔案」列出的驗收測試都不得改寫，
# 唯一放行的是 Edit／MultiEdit 只刪除含 acceptance-pending 的整行（實作棒解除自己任務的停用標記）。
# 放在 allowed_paths 之前：開洞不能解開驗收鎖。
PENDING_MARK="acceptance-pending"

# 清單是否鎖定：有一行「鎖定：是」（容許清單符號與粗體）
manifest_locked() {
  tr -d '\r' < "$1" | grep -Eq '^[-*[:space:]]*(\*\*)?鎖定(\*\*)?[[:space:]]*(：|:)[[:space:]]*(\*\*)?是'
}

# 清單的「## 鎖定檔案」節裡，每行反引號包住的路徑
manifest_files() {
  tr -d '\r' < "$1" \
    | sed -n '/^##[[:space:]]*鎖定檔案/,/^## /p' \
    | sed -n -E 's/^[[:space:]]*[-*][[:space:]]+`([^`]+)`.*/\1/p'
}

# 這次寫入是否只刪除了停用標記行。Edit 與 MultiEdit 以外一律不算；沒有 node 無法判斷時也不算（拒絕並請使用者手動刪）
only_removes_pending_marks() {
  command -v node >/dev/null 2>&1 || return 1
  printf '%s' "$HOOK_INPUT" | node -e '
    const M = process.argv[1];
    let s = "";
    process.stdin.on("data", d => s += d).on("end", () => {
      try {
        const o = JSON.parse(s), i = o.tool_input || {};
        const edits = o.tool_name === "Edit" ? [i] : o.tool_name === "MultiEdit" ? (i.edits || []) : [];
        // 逐行比對（不含換行）：舊內容只能多出含標記的行
        const byLine = (a, b) => {
          const x = a.split(/\r?\n/), y = b === "" ? [] : b.split(/\r?\n/);
          let j = 0, removed = 0;
          for (const line of x) {
            if (j < y.length && line === y[j]) { j++; continue; }
            if (line.includes(M)) { removed++; continue; }
            return false;
          }
          return j === y.length && removed > 0;
        };
        // 逐段比對（保留換行）：處理「整行連同換行一起刪」的寫法
        const byToken = (a, b) => {
          const x = a.split(/(?<=\n)/);
          let pos = 0, removed = 0;
          for (const t of x) {
            if (b.startsWith(t, pos)) { pos += t.length; continue; }
            if (t.includes(M)) { removed++; continue; }
            return false;
          }
          return pos === b.length && removed > 0;
        };
        const ok = e => typeof e.old_string === "string" && typeof e.new_string === "string"
          && (byLine(e.old_string, e.new_string) || byToken(e.old_string, e.new_string));
        process.exit(edits.length > 0 && edits.every(ok) ? 0 : 1);
      } catch (e) { process.exit(1); }
    });' "$PENDING_MARK" 2>/dev/null
}

check_acceptance_lock() {
  local glob m mrel f
  shopt -s globstar nullglob nocaseglob
  while IFS= read -r glob; do
    [ -z "$glob" ] && continue
    for m in "$ROOT"/$glob; do
      [ -f "$m" ] || continue
      manifest_locked "$m" || continue
      mrel="${m#"$ROOT"/}"
      if matches "$mrel"; then
        deny "shan-guard：\`$REL\` 是鎖定中的驗收條件清單（寫著「鎖定：是」）。要修改驗收，由使用者用編輯器把那一行改成「鎖定：否（票 NN）」後交給 shan-acceptance；不要自己改。"
      fi
      while IFS= read -r f; do
        [ -z "$f" ] && continue
        matches "$f" || continue
        only_removes_pending_marks && return 0
        deny "shan-guard：\`$REL\` 是鎖定中的驗收測試（\`$mrel\` 寫著「鎖定：是」）。實作期間唯一允許的改法，是用 Edit 刪掉自己任務的 \`$PENDING_MARK\` 停用標記整行，其餘一律不改。認為驗收有錯：停下來在草稿區 issues/ 開驗收票，由顧問或使用者裁決；要修改驗收，由使用者把清單那一行改成「鎖定：否（票 NN）」後交給 shan-acceptance。"
      done < <(manifest_files "$m")
    done
  done < <(yaml_list "$GUARD" acceptance_manifests)
  shopt -u globstar nullglob nocaseglob
  return 0
}
check_acceptance_lock

while IFS= read -r p; do
  [ -z "$p" ] && continue
  matches "$p" && exit 0
done < <(yaml_list "$GUARD" allowed_paths)

while IFS= read -r p; do
  [ -z "$p" ] && continue
  if matches "$p"; then
    deny "shan-guard：\`$REL\` 命中受保護路徑 \`$p\`（.shan/guard.yaml）。這是 spec 層級或不可逆的檔案：停下來、在草稿區 issues/ 開票、告知使用者，不要改寫。若是使用者明確要求修改，請使用者暫時調整 guard.yaml 或以 SHAN_GUARD_OFF=1 啟動。"
  fi
done < <(yaml_list "$GUARD" protected_paths)

# 只保護「已存在」的檔：新增同型檔（例如新的 migration 版號）放行
ABS="$FILE"
case "$ABS" in /*|[A-Za-z]:/*) ;; *) ABS="$ROOT/$FILE" ;; esac
while IFS= read -r p; do
  [ -z "$p" ] && continue
  if matches "$p" && [ -e "$ABS" ]; then
    deny "shan-guard：\`$REL\` 是已存在的受保護檔（\`$p\`，.shan/guard.yaml 的 protected_existing_paths）。已套用的 migration 或已核可的文件不得修改，一律新增前向版本。若是使用者明確要求，請使用者暫時調整 guard.yaml 或以 SHAN_GUARD_OFF=1 啟動。"
  fi
done < <(yaml_list "$GUARD" protected_existing_paths)

exit 0
