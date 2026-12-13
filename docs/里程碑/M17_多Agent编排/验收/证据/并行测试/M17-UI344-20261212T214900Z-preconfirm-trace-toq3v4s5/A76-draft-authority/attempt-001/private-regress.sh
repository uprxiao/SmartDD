#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-preconfirm-trace.toq3v4s5 ] || exit 64
[ "$#" -eq 2 ] || exit 64
label=$1
case "$label" in ''|*[!a-z0-9-]*) exit 64;; esac
mode=$2
case "$mode" in characterized) selector='current A76 routes|task-origin preserves';; acceptance-red) selector='unmet acceptance';; *) exit 64;; esac
evidence="$root/$label"
umask 077
mkdir "$evidence" "$evidence/home" "$evidence/tmp" "$evidence/cache"
bin=/private/tmp/willyou-reviewed-integration-build.qb5t2j_q/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
pin=$(/usr/bin/shasum -a 256 "$bin" | /usr/bin/cut -d ' ' -f 1)
[ "$pin" = 4d2cb7466e7240dbed5390e558570d98b74f04832fab8f5ec3e96fc3d0846120 ] || exit 65
cd "$root/source"
if env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$evidence/home" TMPDIR="$evidence/tmp" LANG=en_US.UTF-8 NO_COLOR=1  GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL= UI344_EVIDENCE="$evidence"  WILLYOU_TEST_CACHE_DIR="$evidence/cache" ELECTRON_RUN_AS_NODE=1 "$bin" node_modules/vitest/vitest.mjs run src/main/core/bots/preconfirm-ui344.private.test.ts  --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$evidence/vitest.json" -t "$selector"  >"$evidence/vitest.txt" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" >"$evidence/process-exit.txt"
printf 'UI344 %s exit %s, output %s\n' "$mode" "$rc" "$evidence"
exit "$rc"
