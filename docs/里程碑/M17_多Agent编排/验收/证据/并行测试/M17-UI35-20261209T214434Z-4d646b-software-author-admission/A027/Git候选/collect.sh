#!/bin/bash
set -u
umask 077
private_root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$private_root/source"
date -u +%FT%TZ > "$private_root/start.utc"
env -i PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$private_root/home" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 \
  TMPDIR="$private_root/scratch" WILLYOU_TEST_CACHE_DIR="$private_root/cache" WILLYOU_A027_EVIDENCE_ROOT="$private_root" \
  node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 \
  --reporter=json --outputFile="$private_root/vitest.json" src/main/core/bots/a027-artifact-evidence.private.test.ts > "$private_root/run.log" 2>&1 &
pid=$!
printf '%s\n' "$pid" > "$private_root/runner.pid"
wait "$pid"
rc=$?
printf '%s\n' "$rc" > "$private_root/run.exit"
date -u +%FT%TZ > "$private_root/end.utc"
exit "$rc"
