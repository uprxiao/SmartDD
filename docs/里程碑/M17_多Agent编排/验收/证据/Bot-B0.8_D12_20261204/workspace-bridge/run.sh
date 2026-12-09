#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d12-workspace/home TMPDIR=/tmp/d12-workspace/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d12-workspace/bridge/cache-private
export SMARTDD_FILES_NATIVE_PATH="$PWD/out/native/willyou-files"
node scripts/run-tests.mjs --config /tmp/d12-workspace/bridge/vitest.config.mjs --reporter=verbose
