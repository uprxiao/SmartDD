#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-independent-release-qa.muw944x6 ] || exit 64
[ "$#" -eq 1 ] || exit 64
tag=$1
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$tag"
mkdir -m 700 "$proof"
mkdir -m 700 "$proof/home" "$proof/tmp" "$proof/cache"
cd "$root"
if env -i NO_COLOR=1 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 XDG_CACHE_HOME="$proof/cache" \
 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= UI318_PREFLIGHT_EVIDENCE="$proof" \
 /opt/homebrew/bin/node node_modules/vitest/vitest.mjs run --config vitest-preflight.config.ts --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
 --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then rc=0; else rc=$?; fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
exit "$rc"
