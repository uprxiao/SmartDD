#!/bin/bash
set -u
cd /Users/liubu/hx/4.uprxiao/SmartDD
OUT=/tmp/d12-delegation
mkdir -p "$OUT/rerun/home" "$OUT/rerun/tmp" "$OUT/rerun/cache"
export HOME="$OUT/rerun/home" TMPDIR="$OUT/rerun/tmp/" WILLYOU_TEST_CACHE_DIR="$OUT/rerun/cache" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
node scripts/run-tests.mjs src/main/core/agent/{delegation-service,agent-task-service,agent-run-service,git-workspaces,directory-queue,capabilities-permissions}.test.ts --reporter=default --reporter=json --outputFile="$OUT/rerun/results.json" >"$OUT/rerun/run.log" 2>&1
rc=$?
echo "$rc" >"$OUT/rerun/status.txt"
tail -10 "$OUT/rerun/run.log"
exit "$rc"
