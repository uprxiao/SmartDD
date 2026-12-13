#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
[ "$root" = /private/tmp/willyou-a75-local-regression.5lkrpvru ] || exit 64
[ "$#" -eq 1 ] || exit 64
tag=$1
case "$tag" in ''|*[!a-z0-9-]*) exit 64;; esac
proof="$root/$tag"
mkdir -m 700 "$proof"
mkdir -m 700 "$proof/home" "$proof/tmp" "$proof/cache"
cd "$root/source"
if env -i NO_COLOR=1 WILLYOU_PROJECT_TEXT_NATIVE=1 WILLYOU_TEST_NATIVE_GIT_AUTHOR_POLICY=1 PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$proof/home" TMPDIR="$proof/tmp" LANG=en_US.UTF-8 \
 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
 WILLYOU_TEST_CACHE_DIR="$proof/cache" \
 ELECTRON_RUN_AS_NODE=1 /private/tmp/willyou-reviewed-integration-build.qb5t2j_q/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/main/core/bots/codex-author-executor.test.ts src/main/core/bots/codex-metering-regression.test.ts src/main/core/bots/configuration-service.test.ts src/main/core/bots/draft-service.test.ts src/main/core/bots/memory-service.test.ts src/main/core/bots/missing-output-supplement-regression.test.ts src/main/core/bots/native-git-author-command.test.ts src/main/core/bots/native-git-author-policy.test.ts src/main/core/bots/native-profile-qualification.test.ts src/main/core/bots/official-methods.test.ts src/main/core/bots/plan-service.test.ts src/main/core/bots/project-snapshot-inputs.test.ts src/main/core/bots/project-text-worktree.test.ts src/main/core/bots/software-case-manifest.test.ts src/main/core/bots/software-node-runtime.test.ts src/main/core/bots/software-test-git-tree.test.ts src/main/core/bots/software-test-observation.test.ts src/main/core/bots/software-test-runner.test.ts src/main/core/bots/software-verification-receipt.test.ts src/main/core/bots/team-service.test.ts src/main/core/bots/work-launch.test.ts \
 --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
 --reporter=dot --reporter=json --outputFile="$proof/vitest.json" >"$proof/vitest.txt" 2>&1
then
 rc=0
else
 rc=$?
fi
printf '%s\n' "$rc" >"$proof/process-exit.txt"
printf 'A075 joint regression exit %s. Evidence %s\n' "$rc" "$proof"
exit "$rc"
