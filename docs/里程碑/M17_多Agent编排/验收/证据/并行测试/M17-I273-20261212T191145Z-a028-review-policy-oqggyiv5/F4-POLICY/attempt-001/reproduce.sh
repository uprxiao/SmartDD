#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-a028-review-policy.oqggyiv5 ] || exit 64
cd "$root"
tag=${1:-retake}
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/product-policy-$tag"
mkdir -m 700 "$proof"
node capture-closed.mjs > "$proof/closed-capture.json"
node prepare-driver.mjs > "$proof/driver-delta.json"
node path-preflight.mjs > "$proof/path-preflight.json"
for module in a028-actual-ui.mjs a028-observe.mjs geometry.mjs workflow.mjs seed-base.mjs; do node --check "$module"; done
if /usr/bin/env -i PATH=/usr/bin:/bin LANG=en_US.UTF-8 HOME="$root/home" TMPDIR="$root/scratch" WILLYOU_TEST_CACHE_DIR="$root/cache" \
 /opt/homebrew/Cellar/node/26.5.0_1/bin/node node_modules/vitest/vitest.mjs run --config "$root/vitest.config.ts" \
 --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$proof/vitest.json" > "$proof/vitest.log" 2>&1
then rc=0
else rc=$?
fi
printf '%s\n' "$rc" > "$proof/exit.txt"
exit "$rc"
