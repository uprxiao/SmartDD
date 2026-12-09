#!/bin/bash
set -u
cd /Users/liubu/hx/4.uprxiao/SmartDD
OUT=/tmp/d12-delegation
mkdir -p "$OUT/cache-probe" "$OUT/tmp" "$OUT/home"
export HOME="$OUT/home" TMPDIR="$OUT/tmp/" WILLYOU_TEST_CACHE_DIR="$OUT/cache-probe" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
node scripts/run-tests.mjs --config "$OUT/probe/vitest.config.mjs" --reporter=default --reporter=json --outputFile="$OUT/probe/results.json" >"$OUT/probe/run.log" 2>&1
rc=$?
echo "$rc" >"$OUT/probe/status.txt"
tail -35 "$OUT/probe/run.log"
exit "$rc"
