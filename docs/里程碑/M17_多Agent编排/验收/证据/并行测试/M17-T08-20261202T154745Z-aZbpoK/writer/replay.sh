#!/bin/bash
set -euo pipefail
repo="${1:?repository path}"
mode="${2:-probe}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-writers-replay.XXXXXX)"
mkdir -p "$base/source" "$base/home" "$base/tmp" "$base/cache" "$base/attempt-replay"
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/frozen-source.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
shasum -a 256 -c "$artifact/candidate-source.sha256.txt"
if [ "$mode" = probe ]; then
  mkdir -p research
  cp "$artifact/attempt-004/writer.probe.test.ts" research/writer.probe.test.ts
  cp "$artifact/writer.config.mjs" writer.config.mjs
  config=writer.config.mjs
elif [ "$mode" = regression ]; then
  mkdir -p out/native
  cp "$repo/out/native/willyou-process-identity" out/native/
  expected=$(awk '{print $1}' "$artifact/native-helper-sha256.txt")
  actual=$(shasum -a 256 out/native/willyou-process-identity | awk '{print $1}')
  [[ "$expected" = "$actual" ]]
  cp "$artifact/attempt-003/writer.regression.config.mjs" writer.regression.config.mjs
  config=writer.regression.config.mjs
else echo "probe or regression"; exit 2; fi
set +e
env -i PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin HOME="$base/home" TMPDIR="$base/tmp" SHELL=/bin/zsh WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1 npm_config_offline=true npm_config_audit=false npm_config_fund=false npm_config_update_notifier=false M14_LIVE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" 2>&1 | tee "$base/attempt-replay/vitest.log.txt"
rc=${PIPESTATUS[0]}
echo "$rc" > "$base/attempt-replay/exit-code.txt"
echo "Private diagnostics retained at $base (exit $rc)"
exit "$rc"
