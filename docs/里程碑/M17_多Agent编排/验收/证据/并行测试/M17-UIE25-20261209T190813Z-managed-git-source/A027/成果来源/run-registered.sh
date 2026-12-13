#!/bin/zsh
set -eu
root=$(cd "$(dirname "$0")" && pwd -P)
result="$1"
case "$result" in registered-observed|registered-required) ;; *) exit 2 ;; esac
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0
export WILLYOU_A027_AUTHOR_OBSERVATION="$root/$result.observation.json"
export WILLYOU_A027_REQUIRE_AUTHOR_RECEIPT=0
if [[ "$result" == registered-required ]]; then
  export WILLYOU_A027_REQUIRE_AUTHOR_RECEIPT=1
fi
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run   --maxWorkers=1 --reporter=json --outputFile="$root/$result.vitest.json"   src/main/core/bots/plan-service.test.ts -t 'A027 production implementation submission has no native author provenance gate'
