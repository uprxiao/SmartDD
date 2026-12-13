#!/bin/bash
set -u
umask 077
root=/private/tmp/willyou-a033-retry.Jh5d0rlv
stage="${1:-}"
if [[ "$stage" != default && "$stage" != approved ]]; then exit 2; fi
cd "$root/source"
export WY_A033_RETRY_STAGE="$stage" WILLYOU_TEST_CACHE_DIR="$root/cache" TMPDIR="$root/tmp"
log="$root/evidence/test-$stage.log"
test ! -e "$log" || exit 3
/opt/homebrew/bin/node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json  --outputFile="$root/evidence/test-$stage.vitest.json" src/main/core/bots/a033-retry.private.test.ts > "$log" 2>&1
result=$?
printf '%s\n' "$result" > "$root/evidence/test-$stage.exit"
tail -60 "$log"
exit "$result"
