#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
BASE=/tmp/d12-workspace
export HOME="$BASE/home" TMPDIR="$BASE/tmp/" WILLYOU_TEST_CACHE_DIR="$BASE/cache"
export SMARTDD_FILES_NATIVE_PATH="$PWD/out/native/willyou-files"
export SMARTDD_M9_FILE_BROKER="$SMARTDD_FILES_NATIVE_PATH"
export SMARTDD_ROOT_SCOPE_EVIDENCE="$BASE/root-scope-evidence.json" SMARTDD_READONLY_EVIDENCE="$BASE/readonly-evidence.json"
node scripts/run-tests.mjs src/renderer/features/files/root-scope-acceptance.test.ts src/renderer/features/files/readonly-text-acceptance.test.tsx --reporter=verbose
