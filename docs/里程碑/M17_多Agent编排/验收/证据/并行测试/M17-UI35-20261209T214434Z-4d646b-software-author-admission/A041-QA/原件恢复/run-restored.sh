#!/bin/bash
set -u
umask 077
root=/private/tmp/willyou-a041-case-readiness.RVw51vF1
case "${1:-}" in authorized-system-lease) ;; *) exit 3;; esac
cd "$root/source"
export TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache"
if [[ -e "$root/RESTORED-BLOCKED" || -e "$root/evidence/restored.log" ]]; then exit 10;fi
/opt/homebrew/bin/node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json --outputFile="$root/evidence/restored.vitest.json"  src/main/core/bots/a041-retained-cases-fixed.private.test.ts > "$root/evidence/restored.log" 2>&1
test_exit=$?
printf '%s\n' "$test_exit" > "$root/evidence/restored.exit"
tail -60 "$root/evidence/restored.log"
exit "$test_exit"
