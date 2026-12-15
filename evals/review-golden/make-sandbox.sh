#!/usr/bin/env bash
# 用法：bash make-sandbox.sh <案例目錄名> <輸出目錄>
# 在輸出目錄建一個 git repo：第一個 commit 是 base/（案例有 pre/ 時一併疊上，代表定點之前就存在的程式），
# 第二個 commit 疊上 cases/<案例>/files/。expected.md 不會複製進沙盒，審查者看不到答案。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
case_name="$1"
out="$2"
case_dir="$here/cases/$case_name"
[ -d "$case_dir/files" ] || { echo "找不到案例：$case_name" >&2; exit 1; }
[ -e "$out" ] && { echo "輸出目錄已存在：$out" >&2; exit 1; }

mkdir -p "$out"
cp -r "$here/base/." "$out/"
[ -d "$case_dir/pre" ] && cp -r "$case_dir/pre/." "$out/"
cd "$out"
git init -q -b main
git config user.name "golden-eval"
git config user.email "golden-eval@example.invalid"
git config core.hooksPath /dev/null
git config core.autocrlf false
git add -A
git commit -q -m "chore: 建立基底"
base_sha="$(git rev-parse HEAD)"

cp -r "$case_dir/files/." "$out/"
git checkout -q -b "feat/orders"
git add -A
git commit -q -F "$case_dir/commit-msg.txt"
head_sha="$(git rev-parse HEAD)"

echo "sandbox=$out"
echo "base=$base_sha"
echo "head=$head_sha"
