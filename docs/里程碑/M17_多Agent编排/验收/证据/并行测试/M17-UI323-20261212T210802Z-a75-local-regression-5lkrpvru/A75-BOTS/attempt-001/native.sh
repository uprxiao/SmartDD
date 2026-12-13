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
 ELECTRON_RUN_AS_NODE=1 /private/tmp/willyou-reviewed-integration-build.qb5t2j_q/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/main/core/bots/codex-author-executor.test.ts src/main/core/bots/plan-service.test.ts src/main/core/bots/project-text-worktree.test.ts -t 'requires one authenticated active turn and records the exact original file request before forwarding|requires actual command exit and close, and keeps the original process available for terminal cleanup|binds the original and forwarded bytes when the owner enforces the outer OS sandbox|withdraws the connection and preserves the in-flight effect on withdraw-on-receipt|withdraws the connection and preserves the in-flight effect on worker-disconnect|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 completed actual host candidate leaves both original private execution proofs stable, including parent after the known child terminal|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) recovers the same real OS-confined candidate and M14 provenance after a lost result, without a new Git effect|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent candidate classification cannot authorize a denied native policy or an isolated execution cwd|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent known ordinary registered worktree remains visible if a newer host artifact exists|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original missing-accepted-approval never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original missing-physical-receipt never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original missing-completed-receipt never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original incomplete-completed-payload never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original unconfirmed-M14-intent never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original mismatched-recorded-repository never disappears from the native execution observation|DEV37 durable project text candidate \(actual local Git / controlled separately approved write authority\) DEV118 independent unverified original normal-candidate-file-edit never disappears from the native execution observation|bounded host text candidate primitive \(real Git and physical isolated workspace\) creates a real linked, clean candidate from the original frozen commit without touching dirty original bytes or moving its HEAD' \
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
