#!/usr/bin/env bash
# PreToolUse（Bash、PowerShell）：依 .shan/guard.yaml 的 git 節攔下「絕不該做」的 git 指令。
# 「未經同意不 commit」無法由 hook 判斷同意，不在此處理。

# shellcheck source=lib.sh
case "${BASH_SOURCE[0]}" in */*) . "${BASH_SOURCE[0]%/*}/lib.sh" ;; *) . ./lib.sh ;; esac

# 整份輸入都沒有 git 字樣，指令裡就不會有：大多數指令在這裡結束，不必解析
case "$HOOK_INPUT" in *git*|*\\u*) ;; *) exit 0 ;; esac

guard_file; GUARD="$REPLY"
[ -z "$GUARD" ] && exit 0

json_str tool_input.command; CMD="$REPLY"
[ -z "$CMD" ] && exit 0
case "$CMD" in *git*) ;; *) exit 0 ;; esac

# git 子指令的定位：行首或 ; & | ( { 之後的 git[.exe] [-C <dir>] <sub>
# PowerShell 的 `& git`、`(git ...)`、`git.exe` 也涵蓋
GIT_PREFIX='(^|[;&|({][[:space:]]*)git(\.exe)?[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?'
is_git_sub() { [[ "$CMD" =~ ${GIT_PREFIX}$1([[:space:]]|$) ]]; }

guard_load "$GUARD"
yaml_kv deny_amend; DENY_AMEND="$REPLY"
yaml_kv deny_no_verify; DENY_NO_VERIFY="$REPLY"
yaml_kv deny_force_push; DENY_FORCE_PUSH="$REPLY"
yaml_kv deny_push; DENY_PUSH="$REPLY"
yaml_kv deny_commit_on_default_branch; DENY_COMMIT_DEFAULT="$REPLY"
yaml_kv default_branch; DEFAULT_BRANCH="$REPLY"

if [ "$DENY_AMEND" = "true" ] && is_git_sub commit && [[ "$CMD" =~ --amend ]]; then
  deny "shan-guard：禁止 git commit --amend（.shan/guard.yaml: deny_amend）。審查後的修正一律另開 follow-up commit，保留「原本寫錯、審查後改對」的歷史。"
fi

if [ "$DENY_NO_VERIFY" = "true" ] && [[ "$CMD" =~ --no-verify ]]; then
  deny "shan-guard：禁止 --no-verify（.shan/guard.yaml: deny_no_verify）。hook 被擋就修訊息或內容，不繞過。"
fi

if [ "$DENY_FORCE_PUSH" = "true" ] && is_git_sub push \
   && [[ "$CMD" =~ (--force|--force-with-lease|[[:space:]]-f([[:space:]]|$)) ]]; then
  deny "shan-guard：禁止 force push（.shan/guard.yaml: deny_force_push）。不得改寫已 push 的歷史。"
fi

if [ "$DENY_PUSH" = "true" ] && is_git_sub push; then
  deny "shan-guard：禁止 agent 執行 git push（.shan/guard.yaml: deny_push）。push 由使用者在項目閘門親自執行；需要時請使用者在自己的終端機推送。"
fi

if [ "$DENY_COMMIT_DEFAULT" = "true" ] && [ -n "$DEFAULT_BRANCH" ] && is_git_sub commit; then
  BRANCH="$(git -C "$_SHAN_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
  if [ "$BRANCH" = "$DEFAULT_BRANCH" ]; then
    deny "shan-guard：目前在預設分支 \`$DEFAULT_BRANCH\` 上，禁止 commit（.shan/guard.yaml: deny_commit_on_default_branch）。先依 config G 節開分支。"
  fi
fi

exit 0
