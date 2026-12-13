#!/bin/zsh
root=/private/tmp/willyou-a097-natural-graph-audit.OmzvJlg5
out=$(mktemp -d "$root/attempt.XXXXXXXX") || exit 1
printf '%s\n' "$out"
cd "$root/source" || exit 1
cp "$root/a097-current-software-preflight.test.ts" src/main/core/bots/ || exit 1
cp "$root/a097-current-software-preflight.test.ts" "$out/driver.snapshot"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" A097_OUT="$out/business.json" ELECTRON_RUN_AS_NODE=1
node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=default --reporter=json --outputFile="$out/vitest.json" src/main/core/bots/a097-current-software-preflight.test.ts -t 'A097 structurally valid' >"$out/log" 2>&1
test_exit=$?
printf '%s\n' "$test_exit" >"$out/exit"
tail -n 52 "$out/log"
exit "$test_exit"
