#!/bin/sh
set -eu
root=/private/tmp/willyou-a038-command-direct-git.lH7wsumk
test -s "$root/evidence/frozen-overlay.sha256"
cd "$root/source"
shasum -c "$root/evidence/frozen-overlay.sha256"
exec env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache" \
  /opt/homebrew/bin/node scripts/run-tests.mjs src/main/core/bots/plan-service.a038-command-binding.private.test.ts \
  --maxWorkers=1 --reporter=default --reporter=json --outputFile.json="$root/evidence/vitest.json"
