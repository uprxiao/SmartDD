#!/bin/bash
set -euo pipefail
repo="${1:?repository path}"
mode="${2:-candidate}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-tty-replay.XXXXXX)"
mkdir -p "$base/source" "$base/home" "$base/tmp" "$base/cache" "$base/attempt-replay"
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/frozen-source.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
patch -p1 < "$artifact/terminal-candidate.patch"
shasum -a 256 -c "$artifact/candidate-source.sha256.txt"
mkdir -p research out/native
cp "$repo/out/native/willyou-process-identity" out/native/
expected=$(awk '{print $1}' "$artifact/native-helper-sha256.txt")
actual=$(shasum -a 256 out/native/willyou-process-identity | awk '{print $1}')
[[ "$expected" = "$actual" ]]
cp "$artifact/owned-tty-observer.cc" research/owned-tty-observer.cc
xcrun clang++ -std=c++17 -Wall -Wextra -Werror -O2 research/owned-tty-observer.cc -o out/native/owned-tty-observer
cp "$artifact/research.config.mjs" tty.config.mjs
config=tty.config.mjs
case "$mode" in
 baseline) cp "$artifact/attempt-001/tty.probe.test.ts" research/tty.probe.test.ts; filter=(-t R8-B0);;
 candidate) cp "$artifact/attempt-003/tty.probe.test.ts" research/tty.probe.test.ts; filter=(-t R8-T);;
 r7) cp "$artifact/attempt-004/terminal.probe.test.ts" research/terminal.probe.test.ts; filter=(research/terminal.probe.test.ts);;
 legacy) cp "$artifact/attempt-005/terminal.regression.config.mjs" terminal.regression.config.mjs; config=terminal.regression.config.mjs; filter=();;
 *) echo 'baseline|candidate|r7|legacy'; exit 2;;
esac
set +e
env -i PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin HOME="$base/home" TMPDIR="$base/tmp" SHELL=/bin/zsh WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" "${filter[@]}" 2>&1 | tee "$base/attempt-replay/vitest.log.txt"
rc=${PIPESTATUS[0]}; echo "$rc" > "$base/attempt-replay/exit-code.txt"
echo "Private diagnostics at $base (exit $rc); baseline expected red"
exit "$rc"
