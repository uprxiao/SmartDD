#!/bin/zsh
set -eu
umask 077
source_root=/private/tmp/willyou-a028-i-19rKxb/source
evidence_root=/private/tmp/willyou-a054-i-yTa9xG
private_test=src/main/core/bots/a054-physical-fifo.private.test.ts
cd "$source_root"
test ! -e "$private_test"
test "$(git rev-parse HEAD)" = 8acea80a7f27a85499dd20c9b18f88c815c0c067
trap 'rm -f -- "$private_test"' EXIT
cp "$evidence_root/a054-physical-fifo.private.test.ts" "$private_test"
export TMPDIR="$evidence_root/scratch"
export WILLYOU_TEST_CACHE_DIR="$evidence_root/cache"
export WILLYOU_A054_I_EVIDENCE="$evidence_root"
pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$evidence_root/vitest.json" "$private_test"
