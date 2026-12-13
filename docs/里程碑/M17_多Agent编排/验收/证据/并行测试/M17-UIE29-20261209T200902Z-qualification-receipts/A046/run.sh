#!/bin/bash
set -eu
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 A046_FIXTURE="$root" A046_OUT="$root/business"
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run  --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json"  src/main/core/agent/drivers/claude-sdk.test.ts src/main/core/bots/a046-focused-old-external.test.ts -t 'A046 focused'
