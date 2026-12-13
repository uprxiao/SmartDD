#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-preparation-peer.eqyq7obn ] || exit 64
[ "$#" -eq 1 ] || exit 64
label=$1
case "$label" in ''|*[!a-z0-9-]*) exit 64;; esac
mode=materials
evidence="$root/$label"
umask 077
mkdir "$evidence" "$evidence/home" "$evidence/tmp" "$evidence/cache"
bin=/private/tmp/willyou-ordered-base-build.4czt_dhr/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
pin=$(/usr/bin/shasum -a 256 "$bin" | /usr/bin/cut -d ' ' -f 1)
[ "$pin" = 9c6043574832963166ef96add5b7d6c83c0ab676b1cc5cb2ada06e5ab97e9c2e ] || exit 65
cd "$root/source"
if env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$evidence/home" TMPDIR="$evidence/tmp" LANG=en_US.UTF-8 NO_COLOR=1  GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL=   WILLYOU_TEST_CACHE_DIR="$evidence/cache" ELECTRON_RUN_AS_NODE=1 "$bin" node_modules/vitest/vitest.mjs run src/renderer/features/bots/bots-workspace.test.tsx src/main/core/bots/specialist-preparation.test.ts src/main/core/bots/work-launch.test.ts src/main/core/bots/plan-service.test.ts src/main/core/bots/host-tools.test.ts src/main/core/bots/missing-output-supplement-regression.test.ts src/main/core/agent/wiring.test.ts src/main/core/bots/native-profile-qualification.test.ts src/main/core/bots/specialist-ui349.private.test.ts  --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$evidence/vitest.json"  >"$evidence/vitest.txt" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" >"$evidence/process-exit.txt"
printf 'UI361 %s exit %s, output %s\n' "$mode" "$rc" "$evidence"
exit "$rc"
