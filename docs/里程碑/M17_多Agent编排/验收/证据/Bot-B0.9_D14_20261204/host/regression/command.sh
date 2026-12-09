#!/bin/bash
set -u
cd /Users/liubu/hx/4.uprxiao/SmartDD
OUT=/tmp/d14-host/regression
export HOME="$OUT/home" TMPDIR="$OUT/tmp/" WILLYOU_TEST_CACHE_DIR="$OUT/cache" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
node scripts/run-tests.mjs src/main/core/agent/{agent-run-service,agent-task-service,agent-store,delegation-service,directory-queue,git-workspaces,capabilities-permissions}.test.ts --maxWorkers 1 --reporter=default --reporter=json --outputFile="$OUT/results.json" >"$OUT/run.log" 2>&1
rc=$?
echo "$rc" >"$OUT/status.txt"
tail -30 "$OUT/run.log"
exit "$rc"
