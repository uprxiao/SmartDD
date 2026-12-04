#!/bin/bash
set -euo pipefail
repo="${1:?repository path}"
bin="${2:?actual installed native codex binary path}"
mode="${3:-final}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-r10-replay.XXXXXX)"
mkdir -p "$base/source" "$base/home" "$base/tmp" "$base/cache" "$base/attempt-replay"
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cp "$artifact/r9-candidate-bindings.json" "$artifact/r9-source-audit.json" "$artifact/r9-native-manifest.json" "$base/"
python3 "$artifact/prepare-role-packs.py" "$base" "$base/attempt-replay"
cd "$base/source"
shasum -a 256 -c "$artifact/frozen-source.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
patch -p1 < "$artifact/terminal-candidate.patch"
patch -p1 < "$artifact/r7-launch-candidate.patch"
shasum -a 256 -c "$artifact/merged-source.sha256.txt"
shasum -a 256 -c "$artifact/actual-driver-source.sha256.txt"
mkdir -p research out/native
cp "$repo/out/native/willyou-process-identity" out/native/
[[ "$(shasum -a 256 out/native/willyou-process-identity|awk '{print $1}')" = "$(awk '{print $1}' "$artifact/native-helper.sha256.txt")" ]]
[[ "$(shasum -a 256 "$bin"|awk '{print $1}')" = "$(awk '{print $1}' "$artifact/codex-binary.sha256.txt")" ]]
version=$(env -i PATH=/usr/local/bin:/usr/bin:/bin HOME="$base/home" CODEX_HOME="$base/home" TMPDIR="$base/tmp" /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network*)' "$bin" --version)
[[ "$version" = "codex-cli 0.171.0" ]]
case "$mode" in
 first-red) attempt=001;;
 resume-red) attempt=002;;
 final) attempt=004;;
 *) echo 'first-red|resume-red|final'; exit 2;;
esac
cp "$artifact/attempt-$attempt/driver.probe.test.ts" research/driver.probe.test.ts
cp "$artifact/driver.config.mjs" driver.config.mjs
set +e
env -i PATH=/usr/local/bin:/usr/bin:/bin HOME="$base/home" TMPDIR="$base/tmp" SHELL=/bin/zsh WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" M17_CODEX_NATIVE="$bin" M17_CODEX_VERSION=0.171.0 ELECTRON_RUN_AS_NODE=1 ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config driver.config.mjs 2>&1 | tee "$base/attempt-replay/vitest.log.txt"
rc=${PIPESTATUS[0]};echo "$rc" > "$base/attempt-replay/exit-code.txt"
echo "Private diagnostics at $base (exit $rc)"
exit "$rc"
