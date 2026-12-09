#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d15-root/vitest-home TMPDIR=/tmp/d15-root/vitest-tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d15-root/vitest-cache
node scripts/run-tests.mjs --config /tmp/d15-root/vitest.config.mjs --reporter=verbose
