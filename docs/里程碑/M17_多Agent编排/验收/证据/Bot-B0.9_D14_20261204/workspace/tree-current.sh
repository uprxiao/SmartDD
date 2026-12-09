#!/bin/bash
set -o pipefail
cd /Users/liubu/hx/4.uprxiao/SmartDD
BASE=/tmp/d14-workspace
export HOME="$BASE/home" TMPDIR="$BASE/tmp/" WILLYOU_TEST_CACHE_DIR="$BASE/tree-cache"
export SMARTDD_M9_FILE_BROKER="$PWD/out/native/willyou-files"
export SMARTDD_TREE_FIXTURES="$BASE/evidence/tree-manifest.json" SMARTDD_TREE_EVIDENCE="$BASE/evidence/tree-current-result.json"
node scripts/run-tests.mjs --config "$BASE/vitest-tree.config.mjs" --reporter=verbose
