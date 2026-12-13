#!/bin/zsh
set -eu
h=$(cat /private/tmp/willyou-a033-recovery-code-current)
[[ "$h" == /private/tmp/willyou-a033-recovery-code.* ]]
cd "$h/source"
run_case="$1"
shift
set +e
env -i PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$h/home" TMPDIR="$h/tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$h/cache" node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$h/$run_case.json" "$@" > "$h/$run_case.txt" 2>&1
suite_exit=$?
printf '%s\n' "$suite_exit" > "$h/$run_case.exit"
tail -16 "$h/$run_case.txt"
exit "$suite_exit"
