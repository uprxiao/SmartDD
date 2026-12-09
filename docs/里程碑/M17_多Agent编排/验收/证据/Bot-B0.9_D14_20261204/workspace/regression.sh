#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
BASE=/tmp/d14-workspace
export HOME="$BASE/home" TMPDIR="$BASE/tmp/" WILLYOU_TEST_CACHE_DIR="$BASE/cache"
export SMARTDD_FILES_NATIVE_PATH="$PWD/out/native/willyou-files" SMARTDD_M9_FILE_BROKER="$PWD/out/native/willyou-files"
export SMARTDD_TREE_FIXTURES="$BASE/evidence/tree-manifest.json" SMARTDD_TREE_EVIDENCE="$BASE/evidence/tree-result.json"
export SMARTDD_ROOT_SCOPE_EVIDENCE="$BASE/evidence/root-scope-result.json" SMARTDD_READONLY_EVIDENCE="$BASE/evidence/readonly-result.json"
node scripts/run-tests.mjs src/renderer/features/agent-tasks/workspace-panels.test.tsx src/renderer/features/agent-tasks/workspace-panels-store.test.ts src/renderer/features/agent-tasks/agent-terminal.test.tsx src/renderer/features/browser/workspace.test.tsx src/renderer/features/browser/presentation-race.test.tsx src/renderer/features/files/workspace-tree-native-acceptance.test.tsx src/renderer/features/files/root-scope-acceptance.test.ts src/renderer/features/files/readonly-text-acceptance.test.tsx src/main/core/agent/manual-terminal.test.ts src/main/core/browser/__tests__/workspace.test.ts --reporter=verbose
