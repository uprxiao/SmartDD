#!/bin/bash
set -eu
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root/source"
case "${1:-}" in observed|required) ;; *) exit 2 ;; esac
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 WILLYOU_A038_PRECREATE_EVIDENCE="$root/$1"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0
export WILLYOU_A038_REQUIRE_GATE=0
if [ "$1" = required ]; then WILLYOU_A038_REQUIRE_GATE=1; fi
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run   --maxWorkers=1 --reporter=json --outputFile="$root/$1/vitest.json"   src/main/core/agent/delegation-service.test.ts -t 'A038 accepted managed Git base before production worktree add'
