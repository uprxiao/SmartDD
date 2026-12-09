#!/bin/zsh
# Exact independent U/I fixture; no shared UI/supplier or network.
set -eu
D=/private/tmp/willyou-dev33-b-FH1wPx
cd "$D/source"
mkdir -p "$D/repro"/{home,tmp,cache}
env -i PATH="/usr/bin:/bin:/usr/sbin:/sbin" HOME="$D/repro/home"  TMPDIR="$D/repro/tmp/" XDG_CACHE_HOME="$D/repro/cache" WILLYOU_TEST_CACHE_DIR="$D/repro/cache/vite" ELECTRON_RUN_AS_NODE=1  "$D/source/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" "$D/source/node_modules/vitest/vitest.mjs"  run src/main/core/bots/dev33-b-runtime.test.ts --maxWorkers=1 --reporter=dot --reporter=json --outputFile="$D/repro/vitest.json" "$@"
