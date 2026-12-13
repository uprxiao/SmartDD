#!/bin/sh
set -eu
root="$1"
build=/private/tmp/willyou-writer-cold.H2MDIKMu
app="$build/package/mac-arm64/WillYou.app"
[ "$(shasum -a 256 "$app/Contents/Resources/app.asar" | cut -d ' ' -f 1)" = 437e07bc53030e2697f1a392e908fe3b0e26f8a0e8dd230822b0494d56fcf2ba ]
cd "$build/build-source"
casePath=src/main/core/agent/a005-local-qual.private.test.ts
helperPath=src/main/core/agent/local-inventory.ts
test ! -e "$casePath" && test ! -e "$helperPath"
trap 'rm -f "$casePath" "$helperPath"' EXIT
install -m 600 "$root/a005-local-qual.private.test.ts" "$casePath"
install -m 600 "$root/local-inventory.ts" "$helperPath"
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WY_A005_QUAL_ROOT="$root" WILLYOU_TEST_CACHE_DIR="$root/cache" "$app/Contents/MacOS/WillYou" node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json" "$casePath"
