#!/bin/zsh
set -eu
umask 077
job=/private/tmp/willyou-a025-a041-host-wq2P8q
private_test=src/main/core/bots/a025-a041-production-boundary.private.test.ts
cd "$job/source"
test ! -e "$private_test"
test "$(git rev-parse HEAD)" = 8acea80a7f27a85499dd20c9b18f88c815c0c067
trap 'rm -f -- "$private_test"' EXIT
cp "$job/a025-a041-production-boundary.private.test.ts" "$private_test"
export TMPDIR="$job/scratch"
export WILLYOU_TEST_CACHE_DIR="$job/cache"
export WILLYOU_A025_I_EVIDENCE="$job"
pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$job/vitest.json" "$private_test"
