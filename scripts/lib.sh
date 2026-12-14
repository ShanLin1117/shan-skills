#!/usr/bin/env bash
# shan-skills harness 層共用函式。由 guard-*.sh source，不單獨執行。
#
# 約定：
#   - hook 的輸入是 stdin 的 JSON（tool_name / tool_input / cwd）
#   - 任何自身錯誤一律放行（exit 0、不輸出），護欄不得因為自己壞掉而擋住工作
#   - 拒絕時輸出 PreToolUse 的 permissionDecision JSON 並 exit 0

set -u

HOOK_INPUT="$(cat 2>/dev/null || true)"

# json_get <點路徑>：從 HOOK_INPUT 取字串值，例如 json_get tool_input.file_path
# 優先用 node（Claude Code 的 npm 安裝必有），其次 jq，最後 sed 粗略比對
json_get() {
  local path="$1"
  if command -v node >/dev/null 2>&1; then
    printf '%s' "$HOOK_INPUT" | node -e '
      let s = "";
      process.stdin.on("data", d => s += d).on("end", () => {
        try {
          const o = JSON.parse(s);
          const v = process.argv[1].split(".").reduce((a, k) => a == null ? undefined : a[k], o);
          if (v != null) process.stdout.write(String(v));
        } catch (e) {}
      });' "$path" 2>/dev/null
  elif command -v jq >/dev/null 2>&1; then
    printf '%s' "$HOOK_INPUT" | jq -r --arg p "$path" 'getpath($p | split(".")) // empty' 2>/dev/null
  else
    local key="${path##*.}"
    printf '%s' "$HOOK_INPUT" \
      | sed -n -E "s/.*\"$key\"[[:space:]]*:[[:space:]]*\"((\\\\.|[^\"\\\\])*)\".*/\1/p" \
      | head -1 \
      | sed -e 's/\\"/"/g' -e 's#\\/#/#g' -e 's/\\\\/\\/g'
  fi
}

# json_str_bash <鍵>：不啟動行程，從 HOOK_INPUT 取頂層字串欄位（cwd 這類簡單值）。
# 字串內的引號一定被跳脫成 \"，所以 "鍵": 只會比對到真正的鍵。結果放在 REPLY
json_str_bash() {
  REPLY=""
  local re="\"$1\"[[:space:]]*:[[:space:]]*\"((\\\\.|[^\"\\\\])*)\""
  [[ "$HOOK_INPUT" =~ $re ]] || return 0
  REPLY="${BASH_REMATCH[1]}"
  REPLY="${REPLY//\\\\/\\}"
  REPLY="${REPLY//\\\//\/}"
}

# git_top <路徑>：往上找第一個含 .git 的目錄，結果放在 REPLY。不啟動 git：hook 每次寫檔與每個指令都跑，
# 在 Windows 上一個行程就要大半秒
git_top() {
  REPLY=""
  local d="${1%/}"
  while [ -n "$d" ]; do
    if [ -e "$d/.git" ]; then REPLY="$d"; return 0; fi
    case "$d" in */*) d="${d%/*}" ;; *) return 0 ;; esac
  done
}

# git_common <工作樹根>：共用的 .git 目錄，結果放在 REPLY。主 checkout 的 .git 是目錄；
# worktree 的 .git 是一行「gitdir: <主 repo>/.git/worktrees/<名稱>」
git_common() {
  REPLY=""
  local g="$1/.git" line=""
  if [ -d "$g" ]; then REPLY="$g"; return 0; fi
  [ -f "$g" ] || return 0
  IFS= read -r line < "$g" || true
  line="${line#gitdir:}"; line="${line# }"; line="${line%$'\r'}"; line="${line//\\//}"
  case "$line" in /*|[A-Za-z]:/*) ;; *) line="$1/$line" ;; esac
  case "$line" in */worktrees/*) REPLY="${line%/worktrees/*}" ;; *) REPLY="$line" ;; esac
}

# 這次寫入的檔案（Edit／Write／MultiEdit 的 file_path，NotebookEdit 的 notebook_path），反斜線轉斜線。
# 輸入裡沒有這兩個鍵就不啟動 node（Bash／PowerShell 的 hook）
HOOK_FILE=""
case "$HOOK_INPUT" in
  *'"file_path"'*|*'"notebook_path"'*)
    HOOK_FILE="$(json_get tool_input.file_path)"
    [ -z "$HOOK_FILE" ] && HOOK_FILE="$(json_get tool_input.notebook_path)"
    HOOK_FILE="${HOOK_FILE//\\//}"
    ;;
esac

# 專案根。基準是 CLAUDE_PROJECT_DIR，沒有就用 stdin 的 cwd。
# session 在 git worktree 裡工作時，CLAUDE_PROJECT_DIR 可能仍指向主 checkout，那邊的 guard.yaml、
# spec 與分支都不是這次動作的對象。所以：被寫入的檔案（沒有就看 cwd）若落在「同一個 repo 的另一個
# worktree」，改以該 worktree 為根，並保留基準在 repo 內的子目錄位移。
# 不同 repo、submodule 或不在 git 裡，一律維持基準，行為與舊版相同。結果放在 _SHAN_ROOT
_resolve_root() {
  local base cwd hint top base_top cand_common base_common
  json_str_bash cwd; cwd="${REPLY//\\//}"; cwd="${cwd%/}"
  base="${CLAUDE_PROJECT_DIR:-}"
  [ -z "$base" ] && base="$cwd"
  base="${base//\\//}"; base="${base%/}"
  _SHAN_ROOT="$base"

  if [ -n "$HOOK_FILE" ]; then
    case "$HOOK_FILE" in
      /*|[A-Za-z]:/*) hint="$HOOK_FILE" ;;
      *) hint="${cwd:-$base}/$HOOK_FILE" ;;
    esac
  else
    hint="$cwd"
  fi
  [ -n "$hint" ] && [ -n "$base" ] || return 0

  git_top "$hint"; top="$REPLY"
  git_top "$base"; base_top="$REPLY"
  [ -n "$top" ] && [ -n "$base_top" ] || return 0
  [ "${top,,}" = "${base_top,,}" ] && return 0
  git_common "$top"; cand_common="$REPLY"
  git_common "$base_top"; base_common="$REPLY"
  [ -n "$cand_common" ] && [ "${cand_common,,}" = "${base_common,,}" ] || return 0

  _SHAN_ROOT="$top${base:${#base_top}}"
}

# source 時直接算一次（不經 $( ) 子 shell）；之後 project_root 常在子 shell 裡呼叫
_SHAN_ROOT=""
_resolve_root
project_root() {
  printf '%s' "$_SHAN_ROOT"
}

# guard.yaml 路徑；不存在或全域停用時回傳空字串
guard_file() {
  [ "${SHAN_GUARD_OFF:-0}" = "1" ] && return 0
  local f="$(project_root)/.shan/guard.yaml"
  [ -f "$f" ] && printf '%s' "$f"
}

# yaml_list <檔> <頂層鍵>：列出該鍵底下「  - 值」的每一項，略過樣板佔位符 <...>
yaml_list() {
  local file="$1" key="$2"
  sed -n -E "/^$key:[[:space:]]*(#.*)?$/,/^[^[:space:]#]/p" "$file" \
    | sed -n -E 's/^[[:space:]]+-[[:space:]]*"?([^"#]*[^"#[:space:]])"?[[:space:]]*(#.*)?$/\1/p' \
    | grep -v '^<' || true
}

# yaml_kv <檔> <鍵>：取第一個符合的純量值（任意縮排），去掉引號與行尾註解
yaml_kv() {
  local file="$1" key="$2"
  sed -n -E "s/^[[:space:]]*$key:[[:space:]]*\"?([^\"#]*[^\"#[:space:]])\"?[[:space:]]*(#.*)?$/\1/p" "$file" \
    | head -1 | grep -v '^<' || true
}

# deny <理由>：輸出拒絕決定並結束
deny() {
  local reason="$1"
  reason="${reason//\\/\\\\}"
  reason="${reason//\"/\\\"}"
  reason="${reason//$'\n'/ }"
  printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' "$reason"
  exit 0
}
