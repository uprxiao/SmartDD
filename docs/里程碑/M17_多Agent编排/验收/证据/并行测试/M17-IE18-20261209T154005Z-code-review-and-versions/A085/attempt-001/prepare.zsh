#!/bin/zsh
set -eu
umask 077
root=${0:A:h}
[[ "$root" == /private/tmp/willyou-a085-package-preview.w6X9bfQs ]]
[[ "$HOME" == "$root/home" ]]
cd "$root/source"
name=src/main/core/bots/a085-package-preview.private.test.ts
test ! -e "$name"
trap 'rm -f -- "$name"' EXIT
cp "$root/a085-package-preview.private.test.ts" "$name"
export TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache" WILLYOU_A085_I_EVIDENCE="$root/evidence" WILLYOU_A085_E_ROOT="$root"
if /opt/homebrew/bin/node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json --outputFile="$root/evidence/seed-vitest.json" -t 'A085 PASS text or raw exits' "$name" > "$root/evidence/seed.log" 2>&1; then
  printf '0\n' > "$root/evidence/seed.exit"
else
  test_result=$?
  printf '%s\n' "$test_result" > "$root/evidence/seed.exit"
  cat "$root/evidence/seed.log"
  exit "$test_result"
fi
cat "$root/evidence/seed.log"
