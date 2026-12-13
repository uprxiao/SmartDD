#!/bin/zsh
root=/private/tmp/willyou-a070-a073-double-method.wrVsdHXU
out=$(mktemp -d "$root/attempt.XXXXXXXX") || exit 1
printf '%s\n' "$out"
cd "$root/source" || exit 1
cp "$root/a070-a073-dual-reopen.test.ts" src/main/core/bots/
cp "$root/a070-a073-dual-reopen.test.ts" "$out/driver.snapshot"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" A073_DUAL_OUT="$out/business.json" ELECTRON_RUN_AS_NODE=1
node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=default --reporter=json --outputFile="$out/vitest.json" src/main/core/bots/a070-a073-dual-reopen.test.ts >"$out/log" 2>&1
test_exit=$?
printf '%s\n' "$test_exit" >"$out/exit"
tail -n 55 "$out/log"
exit "$test_exit"
