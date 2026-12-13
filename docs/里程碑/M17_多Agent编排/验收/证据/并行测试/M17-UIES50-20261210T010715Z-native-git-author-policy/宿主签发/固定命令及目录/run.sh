#!/bin/sh
set -eu
root=/private/tmp/willyou-a038-author-cwd.XHf20sjV
test -s "$root/evidence/frozen-overlay.sha256"
cd "$root/source"
shasum -c "$root/evidence/frozen-overlay.sha256"
exec env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache" \
  /opt/homebrew/bin/node scripts/run-tests.mjs src/main/core/bots/plan-service.a038-command-binding.private.test.ts src/main/core/bots/plan-service.test.ts \
  -t 'A027/A038 binds private Git command directory|A027 seals original native command evidence|A027/A061 registers the same native Git candidate across normal' \
  --maxWorkers=1 --testTimeout=20000 --reporter=default --reporter=json --outputFile.json="$root/evidence/vitest.json"
