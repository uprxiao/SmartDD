#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d14-root/regression/home TMPDIR=/tmp/d14-root/regression/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d14-root/regression/cache
node scripts/run-tests.mjs src/main/db/database-access-gate.test.ts src/main/db/migration-coordinator.test.ts src/main/core/capabilities/capability-service.test.ts --maxWorkers 1 --reporter=default
