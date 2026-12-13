#!/bin/zsh
set -eu
root=$(cd "$(dirname "$0")" && pwd -P)
cd "$root/source"
export HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1
exec node_modules/electron/dist/Electron.app/Contents/MacOS/Electron   node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json"   src/main/core/agent/drivers/claude-sdk.test.ts   src/main/core/agent/drivers/codex-app-server.test.ts   src/main/core/bots/native-profile-qualification.test.ts   -t 'A027-A103 exact managed Codex bridge|A33: host read role|managed Claude exposes only the bound host bridge|managed Claude refuses an unqualified full tier|managed Claude retires a native binding|requires an observation of the current private projection'
