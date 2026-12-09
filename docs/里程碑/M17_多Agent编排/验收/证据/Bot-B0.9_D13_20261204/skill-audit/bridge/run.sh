#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d13-skill-audit/home TMPDIR=/tmp/d13-skill-audit/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d13-skill-audit/bridge/cache-private
node scripts/run-tests.mjs --config /tmp/d13-skill-audit/bridge/vitest.config.mjs --reporter=verbose
