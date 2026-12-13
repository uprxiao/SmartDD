#!/bin/zsh
set -eu
fixture_root="$(cd "$(dirname "$0")" && pwd -P)"
frozen_source=/private/tmp/willyou-author-launch.LnPUIfJ5/source
codex=/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex
app=/private/tmp/willyou-author-receipt.AMo8dDaf/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
private_run="$(mktemp -d /private/tmp/willyou-author-profile-recheck.XXXXXXXX)"
mkdir -m 700 "$private_run/source" "$private_run/evidence" "$private_run/home" "$private_run/tmp"
cp -R "$frozen_source/src" "$frozen_source/resources" "$private_run/source/"
cp "$frozen_source/vitest.config.ts" "$frozen_source/package.json" "$private_run/source/"
ln -s "$frozen_source/node_modules" "$private_run/source/node_modules"
case_path=src/main/core/bots/author-profile-offline.private.test.ts
cp "$fixture_root/source/$case_path" "$private_run/source/$case_path"
cd "$private_run/source"
printf '%s\n' "$private_run"
env -i PATH=/usr/bin:/bin HOME="$private_run/home" TMPDIR="$private_run/tmp" \
  ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$private_run/vitest-cache" \
  WY_OFFLINE_ROOT="$private_run" WY_OFFLINE_CODEX="$codex" \
  "$app" node_modules/vitest/vitest.mjs run "$case_path" --maxWorkers=1 \
  --reporter=verbose --reporter=json --outputFile="$private_run/evidence/vitest.json" \
  > "$private_run/evidence/run.log" 2>&1
