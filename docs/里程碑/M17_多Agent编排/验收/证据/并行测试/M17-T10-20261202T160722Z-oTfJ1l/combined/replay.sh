#!/bin/bash
set -euo pipefail
repo=${1:?repo}; mode=${2:-registry}
artifact=$(cd "$(dirname "$0")" && pwd -P)
p=$(mktemp -d /private/tmp/m17-t10-r8.replay.XXXXXX)
mkdir "$p"/{source,home,tmp,cache,attempt-replay}
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$p/source"
cp -cR "$repo/node_modules" "$p/source/node_modules"
cd "$p/source"
shasum -a 256 -c "$artifact/production-inputs.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
patch -p1 < "$artifact/terminal-candidate.patch"
patch -p1 < "$artifact/r7-launch-candidate.patch"
shasum -a 256 -c "$artifact/combined-source.sha256.txt"
mkdir -p research out/native
cp "$repo/out/native/willyou-process-identity" out/native/
shasum -a 256 -c "$artifact/native-helper.sha256.txt"
cp "$artifact/attempt-001/terminal.probe.test.ts" research/
cp "$artifact/attempt-002/launch.probe.test.ts" research/
cp "$artifact/attempt-010/registry.probe.test.ts" research/
cp "$artifact/launch.config.mjs" research.config.mjs
cp "$artifact/attempt-003/switching.candidate-probe.test.ts" src/main/core/agent/
cp "$artifact/attempt-003/launch.regression.config.mjs" .
case "$mode" in
terminal|launch|registry) config=research.config.mjs; pattern=research/$mode.probe.test.ts ;;
regression) config=launch.regression.config.mjs; pattern= ;;
*) echo 'terminal|launch|registry|regression'; exit 2;;
esac
set +e
env -i PATH=/usr/local/bin:/usr/bin:/bin HOME="$p/home" TMPDIR="$p/tmp" SHELL=/bin/zsh WILLYOU_TEST_CACHE_DIR="$p/cache" M17_ATTEMPT="$p/attempt-replay" ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" $pattern 2>&1 | tee "$p/attempt-replay/vitest.txt"
rc=${PIPESTATUS[0]};echo "$rc" > "$p/attempt-replay/exit.txt";echo "Private diagnostics $p; rc=$rc";exit "$rc"
