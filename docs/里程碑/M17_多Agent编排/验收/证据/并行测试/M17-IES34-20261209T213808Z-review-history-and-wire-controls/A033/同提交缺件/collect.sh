#!/bin/bash
set -u
umask 077
private_root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$private_root/source"
date -u +%FT%TZ > "$private_root/evidence/start.utc"
env -i PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$private_root/home" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 \
  TMPDIR="$private_root/tmp" WILLYOU_TEST_CACHE_DIR="$private_root/cache" WILLYOU_A033_ROOT="$private_root" \
  node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 \
  --reporter=json --outputFile="$private_root/evidence/vitest.json" src/main/core/bots/a033-missing-same-sha.private.test.ts > "$private_root/evidence/run.log" 2>&1 &
pid=$!
printf '%s\n' "$pid" > "$private_root/evidence/runner.pid"
wait "$pid"
rc=$?
printf '%s\n' "$rc" > "$private_root/evidence/run.exit"
date -u +%FT%TZ > "$private_root/evidence/end.utc"
exit "$rc"
