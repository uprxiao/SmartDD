#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d14-workspace/home TMPDIR=/tmp/d14-workspace/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d14-workspace/cache
export SMARTDD_FILES_NATIVE_PATH="$PWD/out/native/willyou-files"
node scripts/run-tests.mjs --config /tmp/d14-workspace/vitest.config.mjs --reporter=verbose
