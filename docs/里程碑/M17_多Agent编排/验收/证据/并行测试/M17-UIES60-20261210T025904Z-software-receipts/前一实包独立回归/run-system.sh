#!/bin/sh
set -eu
root=/private/tmp/willyou-a107-current-regression.AHlOE8Tw
app=/private/tmp/willyou-a107-env-seal.7AuLkujP/package/mac-arm64/WillYou.app
native="$app/Contents/Resources/native"
test -x "$app/Contents/MacOS/WillYou"
test -x "$native/software-node/arm64/node"
cd "$root/source"
/usr/bin/env -i PATH=/usr/bin:/bin HOME="$root/system-home" TMPDIR="$root/system-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$root/system-cache" WY_PACKAGE_RESOURCES="$native" "$app/Contents/MacOS/WillYou" node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/evidence/system.vitest.json" src/main/core/bots/a107-runtime.private.test.ts
