#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-a029-host-review._vcborkg ] || exit 64
[ "$#" -eq 1 ] || exit 64
case "$1" in ''|*[!a-z0-9-]*) exit 64;; esac
p="$root/evidence/$1"
mkdir -m 700 "$p"
cd "$root/source"
primary=/private/tmp/willyou-review-dispatch-package.pjq2vjfz/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
if env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$root/final/home" CFFIXED_USER_HOME="$root/final/home" TMPDIR="$root/final/tmp" LANG=en_US.UTF-8 \
  A029_ROOT="$root/final" A029_LOCAL_NODE=/opt/homebrew/bin/node WILLYOU_TEST_CACHE_DIR="$root/final/cache" \
  GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
  NO_COLOR=1 ELECTRON_RUN_AS_NODE=1 "$primary" node_modules/vitest/vitest.mjs run \
  src/main/core/bots/a029-final.private.test.ts --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
  --reporter=dot --reporter=json --outputFile="$p/vitest.json" >"$p/vitest.txt" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" >"$p/process-exit.txt"
cat "$p/vitest.txt"
exit "$rc"
