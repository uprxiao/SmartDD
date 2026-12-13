#!/bin/sh
set -eu
private_root=/private/tmp/willyou-a027-writer-never.DKQyDSsm
test -r "$private_root/adapter-ready.sha256"
cd "$private_root/source"
exec /usr/bin/env -i PATH=/usr/bin:/bin HOME="$private_root/home" TMPDIR="$private_root/tmp" WILLYOU_TEST_CACHE_DIR="$private_root/cache" WILLYOU_A027_WRITER_NEVER_ROOT="$private_root" ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$private_root/evidence/vitest.json" src/main/core/agent/drivers/a027-writer-never.private.test.ts
