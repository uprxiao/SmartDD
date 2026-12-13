#!/bin/zsh
set -eu
umask 077
root=${0:A:h}
[[ "$root" == /private/tmp/willyou-a038-dirty-retention.* ]]
cd "$root/source"
name=src/main/core/bots/a038-dirty-retention.test.ts
test ! -e "$name"
results=$(mktemp -d "$root/results.XXXXXXXX")
mkdir "$results/scratch" "$results/cache"
trap 'rm -f -- "$name"' EXIT
cp "$root/a038-dirty-retention.test.ts" "$name"
export TMPDIR="$results/scratch" WILLYOU_TEST_CACHE_DIR="$results/cache" WILLYOU_DIRTY_GIT_EVIDENCE="$results"
printf '%s\n' "$results"
if pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$results/vitest.json" "$name" > "$results/vitest.log" 2>&1; then
  printf '0\n' > "$results/exit"
else
  test_exit_code=$?
  printf '%s\n' "$test_exit_code" > "$results/exit"
  exit "$test_exit_code"
fi
