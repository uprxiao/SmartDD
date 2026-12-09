#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d13-memory/home TMPDIR=/tmp/d13-memory/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d13-memory/cache
node scripts/run-tests.mjs --config /tmp/d13-memory/vitest.config.mjs --reporter=verbose
