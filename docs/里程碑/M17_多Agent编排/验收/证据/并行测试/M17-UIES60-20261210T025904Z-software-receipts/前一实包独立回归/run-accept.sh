#!/bin/sh
set -eu
root=/private/tmp/willyou-a107-current-regression.AHlOE8Tw
cd "$root/source"
/usr/bin/env -i PATH=/usr/bin:/bin HOME="$root/unit-home" TMPDIR="$root/unit-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$root/unit-cache" node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/evidence/accept.vitest.json" src/main/core/bots/plan-service.test.ts -t 'keeps the original software environment bound through acceptance'
