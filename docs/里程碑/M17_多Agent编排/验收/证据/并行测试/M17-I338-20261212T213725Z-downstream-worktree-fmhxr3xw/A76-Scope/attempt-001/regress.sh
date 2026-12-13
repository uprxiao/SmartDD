#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-downstream-worktree.fmhxr3xw ] || exit 64
[ "$#" -eq 1 ] || exit 64
tag=$1
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$tag"
umask 077
mkdir "$proof" "$proof/home" "$proof/tmp" "$proof/cache"
app=/private/tmp/willyou-reviewed-integration-build.qb5t2j_q/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
pin=$(/usr/bin/shasum -a 256 "$app" | /usr/bin/cut -d ' ' -f 1)
[ "$pin" = 4d2cb7466e7240dbed5390e558570d98b74f04832fab8f5ec3e96fc3d0846120 ] || exit 65
cd "$root/source"
if env -i NO_COLOR=1 WILLYOU_PROJECT_TEXT_NATIVE=1 WILLYOU_TEST_NATIVE_GIT_AUTHOR_POLICY=1 PATH=/usr/bin:/bin:/opt/homebrew/bin  HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL=  WILLYOU_TEST_CACHE_DIR="$proof/cache" WILLYOU_I338_LOCAL_EVIDENCE="$proof/local"  ELECTRON_RUN_AS_NODE=1 "$app" node_modules/vitest/vitest.mjs run src/main/core/bots/plan-service.test.ts -t 'I338'  --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
printf 'A76 local Git I338 exit %s. Evidence %s\n' "$rc" "$proof"
exit "$rc"
