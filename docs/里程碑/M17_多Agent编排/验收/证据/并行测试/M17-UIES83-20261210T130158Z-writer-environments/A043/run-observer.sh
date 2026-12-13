#!/bin/sh
set -eu
root=/private/tmp/willyou-a043-current-integrated.LnLcir
app=/private/tmp/willyou-a011-diagnostic-build.St3pTL8N/package/mac-arm64/WillYou.app
test -x "$app/Contents/MacOS/WillYou"
test -f "$root/artifacts/fixture-plan.json"
cd "$root/source"
/usr/bin/env -i PATH=/usr/bin:/bin HOME="$root/home" TMPDIR="$root/runtime-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$root/cache" "$app/Contents/MacOS/WillYou" node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/artifacts/observer.vitest.json" src/main/core/bots/a043-current-integrated.private.test.ts
