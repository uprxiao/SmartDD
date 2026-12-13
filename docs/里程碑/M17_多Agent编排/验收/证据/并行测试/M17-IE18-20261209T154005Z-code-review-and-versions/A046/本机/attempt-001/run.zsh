#!/bin/zsh
root=/private/tmp/willyou-a046-feedback.cwCCvp3P
results=$(mktemp -d "$root/attempt.XXXXXXXX") || exit 1
printf '%s\n' "$results"
cd "$root/source" || exit 1
cp "$root/a046-real-feedback.test.ts" src/main/core/bots/ || exit 1
cp "$root/a046-real-feedback.test.ts" "$results/driver.snapshot"
export TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" A046_FIXTURE="$root" A046_OUT="$results/business"
pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$results/vitest.json" src/main/core/bots/a046-real-feedback.test.ts >"$results/log" 2>&1
test_exit_code=$?
printf '%s\n' "$test_exit_code" > "$results/exit"
tail -n 60 "$results/log"
exit "$test_exit_code"
