#!/bin/sh
set -eu
root=/private/tmp/willyou-draft-continuity.uds6iyrk
test "$(cd "$(dirname "$0")" && pwd -P)" = "$root"
cd "$root/overlay"
env -i NO_COLOR=1 WILLYOU_PROJECT_TEXT_NATIVE=1 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$root/home" TMPDIR="$root/tmp" LANG=en_US.UTF-8 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 /private/tmp/willyou-ordered-base-build.4czt_dhr/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/renderer/features/bots/bots-workspace.test.tsx -t 'original preparation work|just-submitted preparation result' --configLoader runner --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$root/renderer-vitest.json"
