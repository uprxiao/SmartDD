#!/bin/zsh
set -eu
base=/private/tmp/willyou-m14-stage6.WRvdST
group="$base/g03"
suite="$group/prep-next/a25-codex-tree"
driver="$suite/a25-codex-tree.mjs"
binary="$base/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou"
asar="$base/package/mac-arm64/WillYou.app/Contents/Resources/app.asar"
[[ "$#" -eq 1 && "$1" == attempt-<-> ]] || exit 64
: "${M14_EXPECTED_SOURCE_COMMIT:?Need coordinator frozen source commit}"
: "${M14_EXPECTED_ASAR_SHA256:?Need coordinator exact ASAR hash}"
test "$(pwd -P)" = "$base/source"
test "$(cat "$base/source-commit.txt")" = "$M14_EXPECTED_SOURCE_COMMIT"
test "$(shasum -a 256 "$asar" | cut -d ' ' -f1)" = "$M14_EXPECTED_ASAR_SHA256"
test ! -e "$group/$1"
test ! -e "$group/$1.console.log"
node --check "$driver"
node --check "$suite/protocol.mjs"
node --check "$suite/tree-scenario.mjs"
node "$base/source/scripts/lib/check-cdp-expressions.mjs" "$driver" "$suite/tree-scenario.mjs"
assert_idle() {
  if lsof -nP -iTCP:3425 -sTCP:LISTEN; then return 125; fi
  if lsof -nP "$binary"; then return 125; fi
}
assert_idle
set +e
env -i PATH="$PATH" LANG=en_US.UTF-8 M14_ACCEPTANCE_APP="$binary" \
  node "$driver" "$group/$1" "$M14_EXPECTED_SOURCE_COMMIT" "$M14_EXPECTED_ASAR_SHA256" > "$group/$1.console.log" 2>&1
code=$?
set -e
printf 'A25 %s same-codex-tree exited %s\n' "$1" "$code"
assert_idle
exit "$code"
