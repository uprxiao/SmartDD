#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-version-comparison.0i3tpwts ] || exit 64
[ "$#" -eq 1 ] || exit 64
case "$1" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$1"
mkdir -m 700 "$proof" "$proof/home" "$proof/tmp" "$proof/cache"
cd "$root"
if env -i NO_COLOR=1 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 XDG_CACHE_HOME="$proof/cache" NODE_DISABLE_COMPILE_CACHE=1 \
 /opt/homebrew/bin/node node_modules/vitest/vitest.mjs run --config vitest.config.ts --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
 --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then rc=0; else rc=$?; fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
exit "$rc"
