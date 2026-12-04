#!/bin/bash
set -euo pipefail
repo=${1:?repo}
mode=${2:-candidate}
artifact=$(cd "$(dirname "$0")" && pwd -P)
p=$(mktemp -d /private/tmp/m17-t09-r7.replay.XXXXXX)
mkdir "$p"/{source,home,tmp,cache,attempt}
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$p/source"
cp -cR "$repo/node_modules" "$p/source/node_modules"
cd "$p/source"
shasum -a 256 -c "$artifact/production-inputs.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
mkdir research
cp "$artifact/attempt-007/launch.probe.test.ts" research/launch.probe.test.ts
cp "$artifact/launch.config.mjs" launch.config.mjs
cp "$artifact/attempt-004/switching.candidate-probe.test.ts" src/main/core/agent/
cp "$artifact/attempt-004/launch.regression.config.mjs" launch.regression.config.mjs
config=launch.config.mjs
if [[ "$mode" == candidate || "$mode" == regression ]]; then
  patch -p1 < "$artifact/r7-launch-candidate.patch"
  shasum -a 256 -c "$artifact/final-inputs.sha256.txt"
elif [[ "$mode" != baseline ]]; then echo 'candidate|baseline|regression'; exit 2; fi
[[ "$mode" == regression ]] && config=launch.regression.config.mjs
set +e
env -i PATH=/usr/local/bin:/usr/bin:/bin HOME="$p/home" TMPDIR="$p/tmp" WILLYOU_TEST_CACHE_DIR="$p/cache" M17_ATTEMPT="$p/attempt" ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" 2>&1 | tee "$p/attempt/vitest.txt"
rc=${PIPESTATUS[0]}
echo "$rc" > "$p/attempt/exit.txt"
echo "Private diagnostics at $p; code $rc"
exit "$rc"
