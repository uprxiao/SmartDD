#!/bin/zsh
set -eu
root=/private/tmp/willyou-transfer-preflight.efq4T8ND/regression
repo=/Users/hx/hx/hxWork/SmartDD
package="${2:-/private/tmp/M17-A027-application-bridge.9eug05fd/package/mac-arm64/WillYou.app}"
mode="$1"
mkdir -m 700 "$root/$mode-tmp"
cd "$root"
set +e
/usr/bin/env -i PATH='/opt/homebrew/bin:/usr/bin:/bin' HOME="$root/home" TMPDIR="$root/$mode-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WY_PACKAGE_RESOURCES="$package/Contents/Resources/native" "$repo/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" "$repo/node_modules/vitest/vitest.mjs" run --config "$root/vitest.config.mts" --reporter=json --outputFile="$root/$mode.json" > "$root/$mode.log" 2>&1
result=$?
print -r -- "$result" > "$root/$mode.exit"
tail -n 8 "$root/$mode.log"
exit "$result"
