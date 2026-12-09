#!/bin/bash
set -u
cd /Users/liubu/hx/4.uprxiao/SmartDD
OUT=/tmp/d14-host/long
export HOME="$OUT/home" TMPDIR="$OUT/tmp/" WILLYOU_TEST_CACHE_DIR="$OUT/cache" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null M14_REVIEW_WALL_CLOCK=1
node scripts/run-tests.mjs src/main/core/agent/delegation-service.test.ts -t 'actual FIFO holds a business approval over 61 seconds' --maxWorkers 1 --reporter=default --reporter=json --outputFile="$OUT/results.json" >"$OUT/run.log" 2>&1
rc=$?
echo "$rc" >"$OUT/status.txt"
tail -20 "$OUT/run.log"
exit "$rc"
