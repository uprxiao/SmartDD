#!/bin/bash
# Offline source probe replay; input repository must already contain frozen HEAD and dependencies.
set -euo pipefail
repo="${1:?repository path}"
mode="${2:-combined}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-coordinate-replay.XXXXXX)"
echo "Private replay: $base"
mkdir -p "$base/source" "$base/home" "$base/tmp" "$base/cache" "$base/attempt-replay"
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/production-inputs.sha256.txt"
mkdir -p research
filter=()
case "$mode" in
  baseline) attempt=001;filter=(-t 'F01|F03|F04|F05'); ;;
  strict) attempt=002;patch -p1 < "$artifact/strict-candidate.patch"; ;;
  legacy-regression) attempt=003;patch -p1 < "$artifact/strict-candidate.patch"; ;;
  strict-conflict) attempt=004;patch -p1 < "$artifact/strict-candidate.patch";patch -p1 < "$artifact/attempt-004/test-wiring-only.patch";filter=(src/main/core/agent/delegation-service.test.ts -t 'P1:|G3: explicit worktree|E12/A05:'); ;;
  combined) attempt=007;patch -p1 < "$artifact/combined-final-candidate.patch"; ;;
  conditional-regression) attempt=008;patch -p1 < "$artifact/combined-final-candidate.patch";patch -p1 < "$artifact/attempt-008/test-wiring-only.patch"; ;;
  *) echo "unknown mode";exit 2;;
esac
case "$mode" in
  legacy-regression|strict-conflict|conditional-regression)
    config=coordination.regression.config.mjs
    cp "$artifact/attempt-003/$config" "$config"
    if [[ "$mode" != strict-conflict ]]; then filter=(src/main/core/agent/delegation-service.test.ts src/main/core/agent/directory-queue.test.ts src/main/core/schedules/schedule-acp-regression.test.ts src/main/core/schedules/f38-execution.test.ts); fi;;
  *) config=coordination.config.mjs
    cp "$artifact/attempt-$attempt/$config" "$config"
    cp "$artifact/attempt-$attempt/coordfix.probe.test.ts" research/coordfix.probe.test.ts;;
esac
export HOME="$base/home" TMPDIR="$base/tmp" WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1
set +e
./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" "${filter[@]}" 2>&1 | tee "$base/attempt-replay/vitest.log.txt"
rc=${PIPESTATUS[0]}
echo "$rc" > "$base/attempt-replay/exit-code.txt"
echo "Replay completed; private diagnostics retained at $base (exit $rc)"
exit "$rc"
