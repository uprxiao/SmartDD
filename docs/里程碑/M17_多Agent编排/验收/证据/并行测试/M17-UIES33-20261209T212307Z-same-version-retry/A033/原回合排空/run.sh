#!/bin/bash
set -u
umask 077
root=/private/tmp/willyou-a033-lifecycle.boWX9JfH
cd "$root/source"
export WILLYOU_TEST_CACHE_DIR="$root/cache" TMPDIR="$root/tmp"
test ! -e "$root/evidence/test.log" || exit 3
/opt/homebrew/bin/node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json  --outputFile="$root/evidence/vitest.json" src/main/core/bots/a033-lifecycle.private.test.ts > "$root/evidence/test.log" 2>&1
result=$?
printf '%s\n' "$result" > "$root/evidence/test.exit"
tail -60 "$root/evidence/test.log"
exit "$result"
