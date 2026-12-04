#!/bin/bash
# Reproduce only the isolated offline coordination probes; no shared checkout writes.
set -eu
here=$(cd "$(dirname "$0")" && pwd -P)
repo=$(cd "$1" && pwd -P)
head=0fb65a2cd972a753c5fe87bb8611605684d72bf7
git -C "$repo" cat-file -e "$head^{commit}"
rp=$(mktemp -d /private/tmp/m17-r3-coordination-replay.XXXXXX)
mkdir "$rp"/{snapshot,home,tmp,cache,attempt-replay}
git -C "$repo" archive "$head" src drizzle scripts/run-tests.mjs package.json pnpm-lock.yaml tsconfig.node.json tsconfig.web.json tsconfig.json resources plugins native | tar -x -C "$rp/snapshot"
cp -cR "$repo/node_modules" "$rp/snapshot/node_modules"
mkdir -p "$rp/snapshot/research"
cp "$here/attempt-004/shared-coordination.probe.test.ts" "$rp/snapshot/research/"
cp "$here/attempt-004/coordination.config.mjs" "$rp/snapshot/"
cd "$rp/snapshot"
node=$(command -v node)
echo "private replay root: $rp"
env -i PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$(dirname "$node")" HOME="$rp/home" TMPDIR="$rp/tmp" WILLYOU_TEST_CACHE_DIR="$rp/cache" M17_ATTEMPT="$rp/attempt-replay" "$node" scripts/run-tests.mjs --config coordination.config.mjs > "$rp/attempt-replay/vitest.log.txt" 2>&1
echo "read $rp/attempt-replay/checks.json and vitest.log.txt"
