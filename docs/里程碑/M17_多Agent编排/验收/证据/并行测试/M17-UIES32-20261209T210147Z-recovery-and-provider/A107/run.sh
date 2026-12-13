#!/bin/bash
set -eu
umask 077
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1
export WILLYOU_A107_PRIVATE="$root"
export WILLYOU_A107_PACKAGED_RESOURCES="/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app/Contents/Resources"
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json" src/main/core/bots/a107-cancel-preflight.private.test.ts
