#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-slow-open.3w3paa8h ] || exit 64
[ "$#" -eq 1 ] || exit 64
tag=$1
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$tag"
mkdir -m 700 "$proof"
mkdir -m 700 "$proof/home" "$proof/tmp" "$proof/cache"
cd "$root/source"
if env -i NO_COLOR=1 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 \
 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
 WILLYOU_TEST_CACHE_DIR="$proof/cache" \
 ELECTRON_RUN_AS_NODE=1 /private/tmp/willyou-review-blocked-build.apb6alhi/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/main/core/agent/codex-subscription-binding.test.ts src/main/core/agent/codex-managed-writer-policy.test.ts src/main/core/agent/agent-run-service.test.ts src/main/core/agent/drivers/codex-subscription-binding.test.ts src/main/core/agent/drivers/codex-app-server.test.ts \
 --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
 --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then
 rc=0
else
 rc=$?
fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
printf 'A058 open handshake exit %s. Evidence %s\n' "$rc" "$proof"
exit "$rc"
