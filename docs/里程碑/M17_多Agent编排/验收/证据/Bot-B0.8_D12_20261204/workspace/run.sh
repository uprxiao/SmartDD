#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
BASE=/tmp/d12-workspace
export HOME="$BASE/home" TMPDIR="$BASE/tmp/" WILLYOU_TEST_CACHE_DIR="$BASE/cache"
node scripts/run-tests.mjs \
src/renderer/features/agent-tasks/workspace-panels.test.tsx \
src/renderer/features/agent-tasks/workspace-panels-store.test.ts \
src/renderer/features/agent-tasks/agent-terminal.test.tsx \
src/renderer/features/browser/workspace.test.tsx \
src/renderer/features/browser/presentation-race.test.tsx \
src/renderer/features/files/root-scope-acceptance.test.ts \
src/renderer/features/files/readonly-text-acceptance.test.tsx \
src/main/core/agent/manual-terminal.test.ts \
src/main/core/browser/__tests__/workspace.test.ts \
src/main/core/browser/__tests__/service-access.test.ts \
src/main/core/capabilities/skill-projection.test.ts \
src/main/core/files/watch-ownership-acceptance.test.ts --reporter=verbose
