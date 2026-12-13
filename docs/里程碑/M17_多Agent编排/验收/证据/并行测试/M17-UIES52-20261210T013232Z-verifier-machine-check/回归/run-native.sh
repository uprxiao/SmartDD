#!/bin/zsh
set -eu
suite=$(cd -- "$(dirname -- "$0")" && pwd -P)
label="$1"
shift
cd "$suite/build-source"
set +e
/usr/bin/env -i PATH='/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin' HOME="$suite/home" TMPDIR="$suite/tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_PROJECT_TEXT_NATIVE=1 WILLYOU_TEST_CACHE_DIR="$suite/cache" node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$suite/$label.json" "$@" > "$suite/$label.txt" 2>&1
suite_exit=$?
printf '%s\n' "$suite_exit" > "$suite/$label.exit"
tail -14 "$suite/$label.txt"
exit "$suite_exit"
