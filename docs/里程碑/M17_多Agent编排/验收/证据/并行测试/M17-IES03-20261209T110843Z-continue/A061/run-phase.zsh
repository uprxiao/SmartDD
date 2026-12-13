#!/bin/zsh
set -eu
umask 077
private_root=/private/tmp/willyou-a061-i-W8iyny
source_root="$private_root/source"
private_test=src/main/core/bots/a061-integration-cuts.private.test.ts
test -f "$source_root/$private_test"
cd "$source_root"
test "$(git rev-parse HEAD)" = 8acea80a7f27a85499dd20c9b18f88c815c0c067
export WILLYOU_A061_PHASE="$1"
export WILLYOU_A061_CUT="$2"
export WILLYOU_A061_EVIDENCE="$private_root/$2"
export TMPDIR="$private_root/$2/scratch"
export WILLYOU_TEST_CACHE_DIR="$private_root/cache"
mkdir -p "$TMPDIR"
pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$private_root/$2/$1-vitest.json" "$private_test"
