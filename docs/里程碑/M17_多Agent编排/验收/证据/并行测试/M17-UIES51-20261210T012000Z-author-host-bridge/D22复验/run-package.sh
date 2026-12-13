#!/bin/sh
set -eu
root=/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo
cd "$root/runtime-source"
/usr/bin/env -i PATH=/usr/bin:/bin HOME="$root/runtime-home" TMPDIR="$root/runtime-temp" WILLYOU_TEST_CACHE_DIR="$root/runtime-cache" WILLYOU_A043_CURRENT_ROOT="$root" ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/evidence/package.vitest.json" src/main/core/bots/package-boundary.private.test.ts
