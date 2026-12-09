#!/bin/bash
set -u
cd /Users/liubu/hx/4.uprxiao/SmartDD
OUT=/tmp/d12-delegation/bridge
mkdir -p "$OUT/cache" "$OUT/tmp" "$OUT/home"
export HOME="$OUT/home" TMPDIR="$OUT/tmp/" WILLYOU_TEST_CACHE_DIR="$OUT/cache" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
node scripts/run-tests.mjs --config "$OUT/vitest.config.mjs" --reporter=default --reporter=json --outputFile="$OUT/results.json" >"$OUT/run.log" 2>&1
rc=$?
echo "$rc" >"$OUT/status.txt"
tail -35 "$OUT/run.log"
exit "$rc"
