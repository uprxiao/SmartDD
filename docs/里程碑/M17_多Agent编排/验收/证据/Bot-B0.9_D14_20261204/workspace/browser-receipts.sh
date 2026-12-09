#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
BASE=/tmp/d14-workspace
export HOME="$BASE/home" TMPDIR="$BASE/tmp/" WILLYOU_TEST_CACHE_DIR="$BASE/browser-cache"
node scripts/run-tests.mjs src/main/core/browser/__tests__/service-access.test.ts -t 'reserves one pending tab|shares navigation across independent callers|does not start a deferred tab|preserves action and verification|revalidates previously reviewed saved tabs|allows self without a grant|revokes only this run|A20 reconciles|A21 keeps the expired unknown|A21 refuses redispatch|A17 preserves the admitted action' --reporter=verbose
