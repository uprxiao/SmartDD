#!/bin/zsh
set -eu
suite='/private/tmp/M17-A027-production-registration.q7H1CnUC'
previous='/private/tmp/M17-A027-host-author-broker.KvZAH7XA'
app="$suite/package/mac-arm64/WillYou.app"
source="$suite/build-source"
exe=$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Contents/Info.plist")
[[ -x "$app/Contents/MacOS/$exe" ]]
set +e
env -i PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$suite/pkg-home" TMPDIR="$suite/pkg-tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 "$app/Contents/MacOS/$exe" "$source/scripts/release/native-smoke.cjs" "$app/Contents/Resources" 0.1.7 arm64 > "$suite/package-smoke.txt" 2>&1
smoke_exit=$?
printf '%s\n' "$smoke_exit" > "$suite/package-smoke.exit"
tail -12 "$suite/package-smoke.txt"
[[ "$smoke_exit" == 0 ]] || exit "$smoke_exit"
node "$suite/verify-package.mjs" "$suite" "$previous"
