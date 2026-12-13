#!/bin/zsh
set -eu
umask 077
root=${0:A:h}
[[ "$root" == /private/tmp/willyou-a085-preview-history.* ]]
cd "$root/source"
name=src/main/core/bots/a085-preview-history.test.ts
test ! -e "$name"
results=$(mktemp -d "$root/results.XXXXXXXX")
mkdir "$results/scratch" "$results/cache"
trap 'rm -f -- "$name"' EXIT
cp "$root/a085-preview-history.test.ts" "$name"
export TMPDIR="$results/scratch" WILLYOU_TEST_CACHE_DIR="$results/cache" WILLYOU_A085_I_EVIDENCE="$results"
printf '%s\n' "$results"
if pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$results/vitest.json" "$name" > "$results/vitest.log" 2>&1; then
  printf '0\n' > "$results/exit"
else
  status=$?
  printf '%s\n' "$status" > "$results/exit"
  exit "$status"
fi
