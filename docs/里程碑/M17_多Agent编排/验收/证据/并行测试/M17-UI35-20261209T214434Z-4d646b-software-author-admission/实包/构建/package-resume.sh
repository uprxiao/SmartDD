#!/bin/zsh
set -eu
suite=$(cd -- "$(dirname -- "$0")" && pwd -P)
[[ ! -e "$suite/package" && -f "$suite/build-source/out/main/index.js" ]]
cd "$suite/build-source"
build_path="$suite/pnpm-bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
set +e
(
  /usr/bin/env -i PATH="$build_path" HOME="$suite/pkg-home" TMPDIR="$suite/pkg-tmp" LANG=en_US.UTF-8 SMARTDD_SIGN=0 CSC_IDENTITY_AUTO_DISCOVERY=false npm_config_offline=true npm_config_manage_package_manager_versions=false node node_modules/electron-builder/out/cli/cli.js --mac --dir --arm64 --publish never --config electron-builder.config.cjs "--config.directories.output=$suite/package" "--config.electronDist=$PWD/node_modules/electron/dist" || exit "$?"
  app="$suite/package/mac-arm64/WillYou.app"
  executable=$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Contents/Info.plist")
  /usr/bin/env -i PATH="$build_path" HOME="$suite/pkg-home" TMPDIR="$suite/pkg-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 "$app/Contents/MacOS/$executable" "$PWD/scripts/release/native-smoke.cjs" "$app/Contents/Resources" 0.1.7 arm64
) > "$suite/package.txt" 2>&1
status_code=$?
printf '%s\n' "$status_code" > "$suite/package.exit"
/usr/bin/tail -18 "$suite/package.txt"
exit "$status_code"
