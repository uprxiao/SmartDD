#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
export HOME=/tmp/d13-skill-audit/home TMPDIR=/tmp/d13-skill-audit/tmp/ WILLYOU_TEST_CACHE_DIR=/tmp/d13-skill-audit/cache
node scripts/run-tests.mjs src/main/core/capabilities/capability-registry.test.ts src/main/core/capabilities/skill-projection.test.ts src/main/core/capabilities/managed-skill-links.test.ts src/main/core/capabilities/discovery.test.ts --reporter=verbose
