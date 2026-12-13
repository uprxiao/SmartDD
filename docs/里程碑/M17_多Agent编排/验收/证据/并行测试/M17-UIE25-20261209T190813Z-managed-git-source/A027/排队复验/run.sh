#!/bin/bash
set -eu
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 WILLYOU_A027_DRIFT_EVIDENCE="$root"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run   --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json"   src/main/core/agent/delegation-service.test.ts -t 'A027 queued prepare physical Git source drift after accepted receipt'
