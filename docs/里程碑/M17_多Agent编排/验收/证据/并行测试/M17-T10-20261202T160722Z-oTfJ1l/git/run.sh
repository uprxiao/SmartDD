#!/bin/bash
set -u
base="${1:?base}"; attempt="${2:?attempt}"; probe="${3:?probe}"
cd "$base/source"; a="$base/attempt-$attempt"; mkdir -p "$a"
cp "research/$probe" coordination.config.mjs "$a/"
env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin HOME="$base/home" TMPDIR="$base/tmp" WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$a" ELECTRON_RUN_AS_NODE=1 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config coordination.config.mjs "research/$probe" > "$a/stdout.txt" 2>&1
rc=$?; echo "$rc" > "$a/exit.txt"; cat "$a/stdout.txt"; exit "$rc"
