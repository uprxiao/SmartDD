#!/bin/bash
set -u
umask 077
root=/private/tmp/willyou-a033-review.50krW9IJ
cd "$root/source"
export TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache"
if [[ -e "$root/BLOCKED" || -e "$root/FAIL" ]]; then
  printf '%s\n' 'Two fresh private scope directories required.'
  exit 10
fi
/opt/homebrew/bin/node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json --outputFile="$root/evidence/seed.vitest.json" src/main/core/bots/a033-review.private.test.ts > "$root/evidence/seed.log" 2>&1
test_exit=$?
printf '%s\n' "$test_exit" > "$root/evidence/seed.exit"
tail -75 "$root/evidence/seed.log"
exit "$test_exit"
