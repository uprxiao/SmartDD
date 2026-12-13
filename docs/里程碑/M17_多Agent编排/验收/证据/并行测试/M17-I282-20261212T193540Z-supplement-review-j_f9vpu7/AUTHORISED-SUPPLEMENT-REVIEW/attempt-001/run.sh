#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-post-supplement-review.j_f9vpu7 ] || exit 64
[ "$#" -eq 1 ] || exit 64
case "$1" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$1"
mkdir -m 700 "$proof"
mkdir -m 700 "$proof/home" "$proof/tmp" "$proof/cache"
cd "$root/source"
if env -i NO_COLOR=1 WILLYOU_PROJECT_TEXT_NATIVE=1 WILLYOU_TEST_NATIVE_GIT_AUTHOR_POLICY=1 \
 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 \
 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
 WILLYOU_TEST_CACHE_DIR="$proof/cache" WILLYOU_I282_PROOF="$proof" ELECTRON_RUN_AS_NODE=1 \
 /private/tmp/willyou-review-dispatch-package.pjq2vjfz/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run \
 src/main/core/bots/missing-output-supplement-regression.test.ts -t 'A028 green:|A029 enforces the frozen review after actual author drain \(read-only\)|I282 A028' \
 --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
cat "$proof/vitest.txt"
exit "$rc"
