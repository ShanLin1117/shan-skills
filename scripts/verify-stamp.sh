#!/usr/bin/env bash
# verify-stamp.sh — 完整驗證的印記：證明「這份內容」真的驗證過。
#
# 用法：
#   verify-stamp.sh run <印記檔.json> -- <完整驗證指令…>
#   verify-stamp.sh check <印記檔.json> [--allow <glob>]... [--repo <路徑>] [commit，預設 HEAD]
#
# run：要 commit 的檔案先 git add，再執行。印記記下當下 index 的 tree（= 即將 commit 的內容）、
#      未追蹤且未被忽略的檔案清單、指令、起訖時間與結束代碼；指令輸出存在同名 .log。
#      驗證期間 index 變動或追蹤中的檔案被改，印記作廢。
#      同名印記已存在時，先把舊印記、log 與另存的完整 log（<名稱>.full.log）改名為
#      <名稱>.<舊 tree 前 8 碼>.json／.log／.full.log 保留，
#      讓前一輪審查依據的證據不會被覆寫。
#      結束代碼：驗證指令本身的結束代碼；印記作廢為 90；用法或前置條件錯誤為 2。
# check：commit 的 tree 與印記相同、驗證結束代碼為 0、印記未作廢，才算相符（結束代碼 0）。
#      --allow 可重複，列出驗證後才改、不影響建置的路徑（例如任務文件的勾選）；
#      差異只落在這些路徑時仍算相符，並列出差異。glob 的 ** 跨目錄，* 不跨 /。
#      commit 在哪個 repo 解：--repo 指定的路徑；沒指定就用印記檔所在的 repo（印記放在
#      worktree 的草稿區時，就是那個 worktree）；印記不在 repo 內才用目前目錄。輸出會寫出比對的 repo。
#      不符為 1（找不到印記時列出同目錄現有的印記檔）；用法錯誤為 2。

set -u

usage() { sed -n '4,6p' "$0" >&2; exit 2; }

json_str() {
  local s=$1
  s=${s//\\/\\\\}; s=${s//\"/\\\"}; s=${s//$'\t'/\\t}; s=${s//$'\r'/}; s=${s//$'\n'/\\n}
  printf '"%s"' "$s"
}

# json_get <檔> <鍵>：取頂層的字串、數字或布林值（印記由本腳本產生，一個鍵一行）
json_get() {
  sed -n -E "s/^[[:space:]]*\"$2\"[[:space:]]*:[[:space:]]*\"?([^\",]*)\"?,?[[:space:]]*$/\1/p" "$1" | head -1
}

now() { date '+%Y-%m-%dT%H:%M:%S%z'; }

glob_to_regex() {
  local g=$1 r="" i c
  for ((i = 0; i < ${#g}; i++)); do
    c=${g:i:1}
    if [ "$c" = "*" ] && [ "${g:i+1:1}" = "*" ]; then r+=".*"; i=$((i + 1)); continue; fi
    case "$c" in
      '*') r+="[^/]*" ;;
      '?') r+="[^/]" ;;
      '.' | '+' | '^' | '$' | '(' | ')' | '{' | '}' | '|' | '[' | ']' | '\') r+="\\$c" ;;
      *) r+="$c" ;;
    esac
  done
  printf '^%s$' "$r"
}

cmd_run() {
  [ $# -ge 3 ] || usage
  local stamp=$1; shift
  [ "$1" = "--" ] || usage; shift

  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "verify-stamp：不在 git repo 內" >&2; exit 2; }
  if ! git diff --quiet; then
    echo "verify-stamp：有追蹤中的檔案修改尚未 stage。先 git add 要 commit 的檔案，再驗證：" >&2
    git diff --name-only >&2
    exit 2
  fi

  local tree untracked log start end code tree_after valid=true reason=""
  tree=$(git write-tree)
  untracked=$(git ls-files --others --exclude-standard)
  log="${stamp%.json}.log"
  mkdir -p "$(dirname "$stamp")"

  if [ -f "$stamp" ]; then
    local old_tree suffix
    old_tree=$(json_get "$stamp" tree)
    suffix=${old_tree:0:8}
    [ -n "$suffix" ] || suffix=$(date '+%Y%m%d%H%M%S')
    mv -f "$stamp" "${stamp%.json}.$suffix.json"
    [ -f "$log" ] && mv -f "$log" "${log%.log}.$suffix.log"
    [ -f "${stamp%.json}.full.log" ] && mv -f "${stamp%.json}.full.log" "${stamp%.json}.$suffix.full.log"
    echo "verify-stamp：舊印記保留為 ${stamp%.json}.$suffix.json" >&2
  fi

  start=$(now)
  "$@" 2>&1 | tee "$log"
  code=${PIPESTATUS[0]}
  end=$(now)

  tree_after=$(git write-tree)
  if [ "$tree_after" != "$tree" ]; then
    valid=false; reason="驗證期間 index 有變動"
  elif ! git diff --quiet; then
    valid=false; reason="驗證期間有追蹤中的檔案被修改：$(git diff --name-only | head -5 | tr '\n' ' ')"
  fi

  local arr="[" first=1 f n=0
  while IFS= read -r f; do
    [ -z "$f" ] && continue
    if [ $first -eq 1 ]; then first=0; else arr+=", "; fi
    arr+=$(json_str "$f"); n=$((n + 1))
  done <<<"$untracked"
  arr+="]"

  {
    printf '{\n'
    printf '  "tree": "%s",\n' "$tree"
    printf '  "command": %s,\n' "$(json_str "$*")"
    printf '  "started": "%s",\n' "$start"
    printf '  "finished": "%s",\n' "$end"
    printf '  "exit_code": %s,\n' "$code"
    printf '  "valid": %s,\n' "$valid"
    printf '  "invalid_reason": %s,\n' "$(json_str "$reason")"
    printf '  "log": %s,\n' "$(json_str "$log")"
    printf '  "untracked_count": %s,\n' "$n"
    printf '  "untracked": %s\n' "$arr"
    printf '}\n'
  } >"$stamp"

  echo "verify-stamp：印記寫入 $stamp（tree ${tree:0:12}，結束代碼 $code）" >&2
  if [ "$valid" != true ]; then
    echo "verify-stamp：印記作廢：$reason" >&2
    exit 90
  fi
  exit "$code"
}

cmd_check() {
  [ $# -ge 1 ] || usage
  local stamp=$1; shift
  local commit=HEAD allows=() positional=() repo=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --allow) [ $# -ge 2 ] || usage; allows+=("$2"); shift 2 ;;
      --repo) [ $# -ge 2 ] || usage; repo=$2; shift 2 ;;
      *) positional+=("$1"); shift ;;
    esac
  done
  # --allow 一次只吃一個路徑；寫成 --allow a b 時 b 會落到這裡，被當成 commit
  local allow_hint="放行多個路徑時，每個路徑各帶一次 --allow（例：--allow a.md --allow b.md）"
  if [ ${#positional[@]} -gt 1 ]; then
    echo "verify-stamp：多出的參數 ${positional[*]}——commit 只能給一個。$allow_hint" >&2
    exit 2
  fi
  [ ${#positional[@]} -eq 1 ] && commit=${positional[0]}

  if [ ! -f "$stamp" ]; then
    echo "不符：找不到印記 $stamp"
    local existing
    existing=$(ls -1 "$(dirname "$stamp")"/*.json 2>/dev/null | head -20)
    [ -n "$existing" ] && { echo "同目錄現有的印記檔："; echo "$existing" | sed 's/^/  /'; }
    exit 1
  fi
  # 協調者常在主 checkout 核對 worktree 裡的印記：預設以印記所在的 repo 解 commit，不用目前目錄
  if [ -z "$repo" ]; then
    repo=$(git -C "$(dirname "$stamp")" rev-parse --show-toplevel 2>/dev/null) || repo=.
  fi
  git -C "$repo" rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "verify-stamp：$repo 不在 git repo 內" >&2; exit 2; }
  local where
  where=$(git -C "$repo" rev-parse --show-toplevel)
  g() { git -C "$repo" "$@"; }
  local tree valid code ctree status=0
  tree=$(json_get "$stamp" tree)
  valid=$(json_get "$stamp" valid)
  code=$(json_get "$stamp" exit_code)
  ctree=$(g rev-parse --verify -q "$commit^{tree}") || {
    echo "verify-stamp：解不開 commit「$commit」。若它是要放行的路徑：$allow_hint" >&2
    exit 2
  }

  [ "$valid" = "true" ] || { echo "不符：印記已作廢（$(json_get "$stamp" invalid_reason)）"; status=1; }
  [ "$code" = "0" ] || { echo "不符：驗證結束代碼為 $code"; status=1; }

  if [ "$tree" != "$ctree" ]; then
    local diffs p a ok disallowed=()
    diffs=$(g diff --name-only "$tree" "$ctree" 2>/dev/null) || { echo "不符：印記的 tree ${tree:0:12} 已不在 repo 內"; exit 1; }
    while IFS= read -r p; do
      [ -z "$p" ] && continue
      ok=0
      for a in "${allows[@]+"${allows[@]}"}"; do
        if [[ "$p" =~ $(glob_to_regex "$a") ]]; then ok=1; break; fi
      done
      [ $ok -eq 1 ] || disallowed+=("$p")
    done <<<"$diffs"
    if [ ${#disallowed[@]} -gt 0 ]; then
      echo "不符：commit $(g rev-parse --short "$commit")（repo $where）與印記驗證過的內容不同，差異檔案："
      printf '  %s\n' "${disallowed[@]:0:10}"
      [ ${#disallowed[@]} -gt 10 ] && echo "  …共 ${#disallowed[@]} 個"
      status=1
    else
      echo "提醒：驗證後只改了放行路徑：$(echo "$diffs" | tr '\n' ' ')"
    fi
  fi

  if [ $status -eq 0 ]; then
    echo "相符：commit $(g rev-parse --short "$commit")（repo $where）的內容即印記驗證過的內容（tree ${tree:0:12}，$(json_get "$stamp" finished)）"
  fi

  local n
  n=$(json_get "$stamp" untracked_count)
  if [ "${n:-0}" -gt 0 ]; then
    echo "提醒：驗證時有 $n 個未追蹤檔案參與，沒有進 commit（確認它們不是漏 add 的檔案）："
    sed -n -E 's/^[[:space:]]*"untracked":[[:space:]]*\[(.*)\][[:space:]]*$/\1/p' "$stamp" | tr ',' '\n' | sed -E 's/^[[:space:]]*"//; s/"$//' | head -10 | sed 's/^/  /'
  fi
  exit $status
}

case "${1:-}" in
  run) shift; cmd_run "$@" ;;
  check) shift; cmd_check "$@" ;;
  *) usage ;;
esac
