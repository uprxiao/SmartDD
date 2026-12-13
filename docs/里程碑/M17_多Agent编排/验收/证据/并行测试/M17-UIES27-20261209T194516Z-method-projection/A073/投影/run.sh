#!/bin/bash
set -eu
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 A073_DUAL_OUT="$root/business.json"
export A073_NATIVE_PROCESS_HELPER='/private/tmp/willyou-a027-git-source.7wgseCP4/source/out/native/willyou-process-identity'
export A073_BUNDLED_CAPABILITIES='/private/tmp/willyou-a027-git-source.7wgseCP4/source/out/capability-bundles'
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run   --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json" src/main/core/bots/a073-real-generation.test.ts
