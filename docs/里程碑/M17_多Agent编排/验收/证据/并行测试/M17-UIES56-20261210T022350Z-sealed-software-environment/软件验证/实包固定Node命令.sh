#!/bin/zsh
set -eu
root=$(cd -- "$(dirname -- "$0")" && pwd -P)
source="$root/build-source"
app="$root/package/mac-arm64/WillYou.app"
resources="$app/Contents/Resources/native"
executable=$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Contents/Info.plist")
[[ "$executable" == 'WillYou' || "$executable" == 'SmartDD' ]]
[[ -x "$app/Contents/MacOS/$executable" && -x "$resources/software-node/arm64/node" ]]
cd "$source"
set +e
/usr/bin/env -i PATH='/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin' HOME="$root/home" TMPDIR="$root/native-proof-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$root/runtime-cache" WY_PACKAGE_RESOURCES="$resources" "$app/Contents/MacOS/$executable" node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$root/runtime-proof.json" src/main/core/bots/a107-runtime.private.test.ts > "$root/runtime-proof.log" 2>&1
actual_exit=$?
printf '%s\n' "$actual_exit" > "$root/runtime-proof.exit"
tail -14 "$root/runtime-proof.log"
exit "$actual_exit"
