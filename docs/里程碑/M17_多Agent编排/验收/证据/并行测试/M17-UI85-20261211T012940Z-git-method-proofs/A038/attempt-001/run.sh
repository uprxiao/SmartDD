#!/bin/sh
set -eu
root="$1"
build='/private/tmp/willyou-writer-cold.H2MDIKMu'
resources="$build/package/mac-arm64/WillYou.app/Contents/Resources"
expected=$(node -e 'process.stdout.write(require(process.argv[1]).after)' "$build/package-verified.json")
[ "$(shasum -a 256 "$resources/app.asar" | cut -d ' ' -f 1)" = "$expected" ]
cd "$root/source"
file=src/main/core/bots/a038-live-chain.private.test.ts
test ! -e "$file"
install -m 600 "$root/a038-live-chain.private.test.ts" "$file"
trap 'rm -f "$file"' EXIT
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" LANG=en_US.UTF-8 ELECTRON_RUN_AS_NODE=1 WILLYOU_A038_AUTHOR_ISSUE_ROOT="$root" WY_AUTHOR_NATIVE_HELPER="$resources/native/willyou-process-identity" WILLYOU_TEST_CACHE_DIR="$root/cache" "$build/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou" node_modules/vitest/vitest.mjs run -t 'A038 physical Codex successor' --maxWorkers=1 --reporter=json --outputFile="$root/vitest.json" "$file"
