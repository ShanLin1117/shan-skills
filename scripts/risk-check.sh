#!/usr/bin/env bash
# risk-check.sh — 高風險升級偵測：本項目的 diff 有沒有碰到 .shan/guard.yaml 的 risk_high_paths。
#
# 用法：
#   risk-check.sh [--guard <guard.yaml>] <base> [head，預設 HEAD]
#
# 比對 git diff --name-only <base>...<head>（三點：從 merge-base 算起，只看本項目的改動；
# 不偵測改名，改名的新舊路徑都算），與 risk_high_paths 的每一條 glob 比對。
# glob 的比對規則與 guard.yaml 的受保護路徑相同：* 與 ** 都跨越 /、不分大小寫——寧可多升不可少升。
# 行尾註解（# 類別）當作類別名稱輸出。
#
# 輸出：每個命中一行「<路徑><TAB><glob><TAB><類別>」。
# 結束代碼：0 沒碰到；1 碰到（項目要升為高風險）；2 用法或前置條件錯誤；
#           3 沒有 guard.yaml 或沒有設定 risk_high_paths（無法機器偵測，呼叫端要如實記下「未偵測」）。

set -u

usage() { sed -n '4,5p' "$0" >&2; exit 2; }

GUARD=""
if [ "${1:-}" = "--guard" ]; then
  [ $# -ge 2 ] || usage
  GUARD=$2; shift 2
fi
[ $# -ge 1 ] && [ $# -le 2 ] || usage
BASE=$1
HEAD=${2:-HEAD}

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "risk-check：不在 git repo 內" >&2; exit 2; }
for ref in "$BASE" "$HEAD"; do
  git rev-parse --verify --quiet "$ref^{commit}" >/dev/null || { echo "risk-check：找不到 commit「$ref」" >&2; exit 2; }
done

if [ -z "$GUARD" ]; then
  GUARD="$(git rev-parse --show-toplevel)/.shan/guard.yaml"
fi
if [ ! -f "$GUARD" ]; then
  echo "risk-check：找不到 $GUARD，無法機器偵測高風險路徑" >&2
  exit 3
fi

# 取 risk_high_paths 區段的每一項：「<glob><TAB><類別>」；略過樣板佔位符 <...>
RULES="$(
  sed -n -E '/^risk_high_paths:[[:space:]]*(#.*)?$/,/^[^[:space:]#]/p' "$GUARD" \
    | sed -n -E 's/^[[:space:]]+-[[:space:]]*"?([^"#]*[^"#[:space:]])"?[[:space:]]*(#[[:space:]]*(.*[^[:space:]]))?[[:space:]]*$/\1\t\3/p' \
    | grep -v '^<' || true
)"
if [ -z "$RULES" ]; then
  echo "risk-check：$GUARD 沒有設定 risk_high_paths，無法機器偵測高風險路徑" >&2
  exit 3
fi

CHANGED="$(git -c core.quotepath=false diff --name-only --no-renames "$BASE...$HEAD")" || { echo "risk-check：git diff 失敗" >&2; exit 2; }

shopt -s nocasematch
hit=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  while IFS=$'\t' read -r glob cat; do
    [ -z "$glob" ] && continue
    # shellcheck disable=SC2053  # 右側刻意不加引號，才會當 glob 比對
    if [[ "$f" == $glob ]]; then
      printf '%s\t%s\t%s\n' "$f" "$glob" "${cat:-未標類別}"
      hit=1
    fi
  done <<<"$RULES"
done <<<"$CHANGED"

exit $hit
