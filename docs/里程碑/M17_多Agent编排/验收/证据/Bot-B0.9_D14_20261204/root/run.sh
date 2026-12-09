#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d14-root/home TMPDIR=/tmp/d14-root/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d14-root/cache
node scripts/run-tests.mjs --config /tmp/d14-root/vitest.config.mjs --reporter=verbose
