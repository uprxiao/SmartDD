#!/bin/zsh
set -eu
umask 077
job=/private/tmp/willyou-a041-negative-gates-wQ7dip
src="$job/source"
name=src/main/core/bots/a041-role-gates.private.test.ts
adapter=src/main/core/bots/a041-testing-connector.private.ts
cd "$src"
test ! -e "$name" && test ! -e "$adapter"
trap 'rm -f -- "$name" "$adapter"' EXIT
cp "$job/a041-role-gates.private.test.ts" "$name"
if [[ -n "${WILLYOU_A041_CONNECTOR:-}" ]]; then
  cp "$job/a041-testing-connector.private.ts" "$adapter"
fi
export TMPDIR="$job/scratch"
export WILLYOU_TEST_CACHE_DIR="$job/cache"
export WILLYOU_A041_WIRED_I_EVIDENCE="$job"
pnpm test --maxWorkers=1 --reporter=default --reporter=json --outputFile="$job/vitest.json" "$name" "$@"
