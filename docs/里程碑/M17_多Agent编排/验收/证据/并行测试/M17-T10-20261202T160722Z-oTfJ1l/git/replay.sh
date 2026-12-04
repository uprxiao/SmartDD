#!/bin/bash
set -euo pipefail
repo="${1:?repository path}"
mode="${2:-candidate}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-r8-git-replay.XXXXXX)"
echo "Private replay: $base"
mkdir -p "$base"/{source,home,tmp,cache,attempt-replay}
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/production-inputs.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
mkdir -p research
path="/usr/bin:/bin:/usr/sbin:/sbin"
case "$mode" in
  candidate) cp "$artifact/attempt-004/r8-git.probe.test.ts" research/; cp "$artifact/attempt-004/coordination.config.mjs" .; config=coordination.config.mjs;;
  red-r7) cp "$artifact/attempt-red/r8-red.probe.test.ts" research/; cp "$artifact/attempt-red/coordination.config.mjs" .; config=coordination.config.mjs;;
  regression) cp "$artifact/attempt-regression/git.regression.config.mjs" .; config=git.regression.config.mjs; path="$(dirname "$(command -v npm)"):$path";;
  *) echo "invalid mode";exit 2;;
esac
set +e
env -i PATH="$path" HOME="$base/home" TMPDIR="$base/tmp" WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null npm_config_offline=true npm_config_audit=false npm_config_fund=false npm_config_update_notifier=false ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" 2>&1 | tee "$base/attempt-replay/stdout.txt"
rc=${PIPESTATUS[0]}
echo "$rc" > "$base/attempt-replay/exit.txt"
echo "Replay completed; private evidence retained at $base (exit $rc; expected red-r7=1)"
exit "$rc"
