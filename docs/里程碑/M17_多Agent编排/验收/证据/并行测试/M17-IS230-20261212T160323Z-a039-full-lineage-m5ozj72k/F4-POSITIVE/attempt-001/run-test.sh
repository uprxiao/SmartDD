#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-a039-full-lineage.m5ozj72k ] || exit 64
[ "$#" -eq 1 ] || exit 64
tag=$1
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
out="$root/$tag"
mkdir -m 700 "$out"
mkdir -m 700 "$out/home" "$out/tmp" "$out/cache"
cd "$root/source"
if env -i NO_COLOR=1 PATH=/usr/bin:/bin HOME="$out/home" TMPDIR="$out/tmp" LANG=en_US.UTF-8 \
 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
 WILLYOU_TEST_CACHE_DIR="$out/cache" WILLYOU_A039_LOCAL_EVIDENCE="$out/lineage.json" \
 /opt/homebrew/Cellar/node/26.5.0_1/bin/node node_modules/vitest/vitest.mjs run src/main/core/bots/plan-service.test.ts \
 --maxWorkers=1 --cache false -t 'A039 keeps and integrates the full independently reviewed V1 to V2 Git lineage' \
 --reporter=dot --reporter=json --outputFile="$out/vitest.json" >"$out/vitest.txt" 2>&1
then
 rc=0
else
 rc=$?
fi
printf '%s\n' "$rc" >"$out/process-exit.txt"
printf 'A039 full production Git lineage exit %s (%s)\n' "$rc" "$out"
exit "$rc"
