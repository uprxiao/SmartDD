#!/bin/bash
# Research replay only, frozen offline fixture; no production workspace edits.
set -euo pipefail
repo="${1:?repository path}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-r6-integrated-replay.XXXXXX)"
echo "Private replay: $base"
mkdir -p "$base"/{source,home,tmp,cache,attempt-replay}
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/production-inputs.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
mkdir -p research
cp "$artifact/attempt-003/"{config-adapter.cjs,candidate-config.sql,integrated.probe.test.ts} research/
cp "$artifact/attempt-003/coordination.config.mjs" .
set +e
env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin HOME="$base/home" TMPDIR="$base/tmp" WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config coordination.config.mjs 2>&1 | tee "$base/attempt-replay/stdout.txt"
rc=${PIPESTATUS[0]}
echo "$rc" > "$base/attempt-replay/exit.txt"
echo "Replay completed; private evidence retained at $base (exit $rc)"
exit "$rc"
