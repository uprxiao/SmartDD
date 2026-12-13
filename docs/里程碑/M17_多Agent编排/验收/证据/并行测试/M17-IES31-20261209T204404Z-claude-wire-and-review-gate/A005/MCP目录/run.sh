#!/bin/bash
set -eu
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 A005_SCHEMA_ROOT="$root"
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run  --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json" src/main/core/bots/a005-prep-schema.private.test.ts
