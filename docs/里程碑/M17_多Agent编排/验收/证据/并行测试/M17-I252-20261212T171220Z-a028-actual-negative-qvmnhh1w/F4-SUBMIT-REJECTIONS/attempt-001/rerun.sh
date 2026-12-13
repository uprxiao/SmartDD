#!/bin/sh
set -eu
root=/private/tmp/willyou-a028-actual-negative.qvmnhh1w
package=/private/tmp/willyou-supplement-package.ms1rdqtf
binary="$package/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou"
original_test_sha=739862a7377d67d14e06bd9c6db57fc72f0fb4d99c982b5f38746aebb23da5c6
sha() { /usr/bin/shasum -a 256 "$1" | /usr/bin/cut -d ' ' -f 1; }
[ "$(/usr/bin/stat -f '%Lp' "$root")" = 700 ]
[ "$(sha "$package/package-verification.json")" = 4a34db24111c4549aaafddef66b1901b7fee56c8bab22a4a71b75b0a2b34562b ]
[ "$(sha "$binary")" = 09a4588230d7f674d17e3381478020fce7b7eea337826658e98857e7f2b5ebaa ]
test_file=src/main/core/bots/a028-git-publication.private.test.ts
[ "$(sha "$root/source/$test_file")" = "$original_test_sha" ]
[ "$(sha "$root/a028-git-publication.private.test.ts")" = "$original_test_sha" ]
/usr/bin/diff -qr "$package/source/resources/bot-methods" "$root/source/resources/bot-methods"
/usr/bin/diff -qr "$package/source/resources/software-verification" "$root/source/resources/software-verification"
round=$(/usr/bin/mktemp -d "$root/round-retake.XXXXXXXX")
printf '%s\n' "$round"
cd "$root/source"
/usr/bin/env -i PATH=/usr/bin:/bin:/opt/homebrew/bin LANG=en_US.UTF-8 HOME="$root/home" TMPDIR="$root/scratch" \
  WILLYOU_TEST_CACHE_DIR="$root/cache" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 \
  GIT_ALLOW_PROTOCOL= WILLYOU_A028_I_EVIDENCE="$round" ELECTRON_RUN_AS_NODE=1 "$binary" \
  node_modules/vitest/vitest.mjs run "$test_file" --maxWorkers=1 --no-file-parallelism --pool=threads --cache false \
  --reporter=dot --reporter=json --outputFile="$round/vitest.json" > "$round/vitest.log" 2>&1
