#!/usr/bin/env bash
# backtest.sh — 時光機回測：把專案切回「修正之前」，讓審查者審當初那段 diff，看它抓不抓得到後來才修的 bug。
#
# 用法：
#   bash backtest.sh [--repo <path>] [--hint none|file|line] <題目檔.tsv> <題號> <輸出目錄>
#
# 題目檔放在專案端（不進 shan-skills），TAB 分隔，一行一題：
#   題號<TAB>定點<TAB>修正前 HEAD<TAB>修正 commit<TAB>類別<TAB>說明
#   - 定點到修正前 HEAD：當初那個項目的改動（審查範圍）
#   - 修正 commit：後來修 bug 的 commit（答案；評分前不要給審查者看）
#   - 說明：bug 是什麼（答案）
#   空行、# 開頭的行與第一欄為「題號」的表頭略過。
#
# 在 --repo（預設為題目檔所在的 git repo）以 git worktree add --detach 把「修正前 HEAD」放到輸出目錄，
# 並依 --hint 印出提示（預設 none）：
#   none 不提示；file 列出修正 commit 動到的檔案；line 再列出修正動到的行（修正前的行號範圍）
#
# 輸出：sandbox=、base=、head=、category=、hint= 幾行，最後一行是清理指令。題目的說明與修正 commit 不印。
# 結束代碼：0 成功；2 用法、題目檔或 git 錯誤。

set -u

usage() { sed -n '4,5p' "$0" >&2; exit 2; }
die() { echo "backtest：$1" >&2; exit 2; }

REPO=""
HINT="none"
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) [ $# -ge 2 ] || usage; REPO=$2; shift 2 ;;
    --hint) [ $# -ge 2 ] || usage; HINT=$2; shift 2 ;;
    --*) die "不認得的選項 $1" ;;
    *) break ;;
  esac
done
[ $# -eq 3 ] || usage
LIST=$1
ID=$2
OUT=$3
case "$HINT" in none|file|line) ;; *) die "--hint 只接受 none、file、line" ;; esac
[ -f "$LIST" ] || die "找不到題目檔：$LIST"
[ -e "$OUT" ] && die "輸出目錄已存在：$OUT"

if [ -z "$REPO" ]; then
  REPO=$(git -C "$(dirname "$LIST")" rev-parse --show-toplevel 2>/dev/null) || die "題目檔不在 git repo 內，請以 --repo 指定"
fi
g() { git -C "$REPO" "$@"; }

ROW=$(awk -F'\t' -v id="$ID" '!/^#/ && $1 == id { print; exit }' "$LIST" | tr -d '\r')
[ -n "$ROW" ] || die "題目檔裡沒有題號 $ID"
IFS=$'\t' read -r _ BASE HEAD FIX CATEGORY _ <<EOF
$ROW
EOF
[ -n "${FIX:-}" ] || die "題號 $ID 的欄位不足（要有 題號、定點、修正前 HEAD、修正 commit、類別、說明）"

for ref in "$BASE" "$HEAD" "$FIX"; do
  g rev-parse --verify --quiet "$ref^{commit}" >/dev/null || die "解不開 commit「$ref」（repo：$REPO）"
done
g merge-base --is-ancestor "$BASE" "$HEAD" || die "定點 $BASE 不是修正前 HEAD $HEAD 的祖先"
g merge-base --is-ancestor "$HEAD" "$FIX" || die "修正前 HEAD $HEAD 不是修正 commit $FIX 的祖先"

g worktree add --quiet --detach "$OUT" "$HEAD" || die "git worktree add 失敗"

echo "sandbox=$OUT"
echo "base=$(g rev-parse "$BASE")"
echo "head=$(g rev-parse "$HEAD")"
echo "category=$CATEGORY"
case "$HINT" in
  none) echo "hint=（不提示）" ;;
  file)
    echo "hint=後來有人修了下列檔案裡的問題："
    g diff --name-only "$HEAD" "$FIX" | sed 's/^/  /'
    ;;
  line)
    echo "hint=後來有人修了下列位置（修正前的行號）的問題："
    g diff -U0 --no-color "$HEAD" "$FIX" | awk '
      /^--- / { f = substr($0, 5); sub(/^a\//, "", f); next }
      /^@@ / {
        split($2, a, ","); start = substr(a[1], 2); n = (a[2] == "" ? 1 : a[2]);
        if (n == 0) printf "  %s:%d（之後插入）\n", f, start;
        else if (n == 1) printf "  %s:%d\n", f, start;
        else printf "  %s:%d-%d\n", f, start, start + n - 1;
      }'
    ;;
esac
echo "清理：git -C \"$REPO\" worktree remove --force \"$OUT\""
