#!/bin/zsh
set -u
m17root=$(cat /private/tmp/willyou-a005-request-shape-current)
cd "$m17root/source" || exit 1
for m17mode in qualification-tools preparation-tools; do
  mkdir -p "$m17root/cache/$m17mode"
  env -i PATH="$PATH" HOME="$m17root/home" TMPDIR="$m17root/tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$m17root/cache/$m17mode" WY_A005_CAPTURE_ROOT="$m17root" WY_A005_CAPTURE_MODE="$m17mode" WY_A005_GUARD_OBSERVER="$m17root/guard-$m17mode.jsonl" node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 src/main/core/agent/a005-request-shape.private.test.ts > "$m17root/capture-$m17mode.txt" 2>&1
  m17_status=$?
  printf '%s\n' "$m17_status" > "$m17root/capture-$m17mode.exit"
  tail -13 "$m17root/capture-$m17mode.txt"
done
[[ $(cat "$m17root/capture-qualification-tools.exit") = 0 && $(cat "$m17root/capture-preparation-tools.exit") = 0 ]]
