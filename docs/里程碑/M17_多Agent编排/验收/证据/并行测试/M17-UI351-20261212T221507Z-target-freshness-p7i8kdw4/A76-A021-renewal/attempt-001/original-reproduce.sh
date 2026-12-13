#!/bin/bash
set -eu
umask 077
root=/private/tmp/willyou-target-freshness.p7i8kdw4
base=/private/tmp/willyou-ordered-base-build.4czt_dhr
src="$root/source"
exe="$base/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou"
testpath=src/main/core/bots/native-profile-qualification.test.ts
testcopy=src/main/core/bots/native-profile-qualification.ui351.private.test.ts
verify() {
  local actual
  actual=$(/usr/bin/shasum -a 256 "$1")
  test "${actual%% *}" = "$2"
}
test "$(cd "$root" && pwd -P)" = "$root"
test "$(cd "$src" && pwd -P)" = "$src"
verify "$base/inputs.json" ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3
verify "$base/package-verification.json" 79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741
verify "$exe" 9c6043574832963166ef96add5b7d6c83c0ab676b1cc5cb2ada06e5ab97e9c2e
verify "$src/$testpath" 9f5a42f54d5a70788ce6925cecc8a7cb5fd9d227159bc6d10f5557c0349074d8
verify "$src/src/main/core/bots/native-profile-qualification.ts" 33f23416849e7082fe5897ae3b9a3ba8ecbd41db4ea2f07a45ca25d9c64baf76
mode=${1:-suite}
case "$mode" in
  suite) title='UI351|rechecks a persisted Codex qualification on cold open' ;;
  target) title='pre-renews an unexpired exact target once' ;;
  controls) title='does not renew a fresh qualified target|cannot renew an original qualification invalidated|rechecks a persisted Codex qualification on cold open' ;;
  *) exit 64 ;;
esac
round=$(mktemp -d "$root/run-$mode.XXXXXXXX")
install -d -m 0700 "$round/home" "$round/tmp" "$round/cache"
tmp_test="$round/private.test.ts"
sed "s|/private/tmp/wy-native-profile-test-|$round/tmp/wy-native-profile-test-|" "$src/$testpath" > "$tmp_test"
cat "$root/freshness-test-block.ts.inc" >> "$tmp_test"
test "$(rg -c -F "mkdtempSync('$round/tmp/wy-native-profile-test-')" "$tmp_test")" = 1
if rg -q -F "mkdtempSync('/private/tmp/wy-native-profile-test-')" "$tmp_test"; then exit 65; fi
cmp -s "$tmp_test" "$src/$testcopy" || cp "$tmp_test" "$src/$testcopy"
cd "$src"
rc=0
env -i PATH=/usr/bin:/bin:/opt/homebrew/bin LANG=en_US.UTF-8 HOME="$round/home" TMPDIR="$round/tmp" WILLYOU_TEST_CACHE_DIR="$round/cache"   NO_COLOR=1 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL=   ELECTRON_RUN_AS_NODE=1 "$exe" node_modules/vitest/vitest.mjs run "$testcopy" -t "$title"   --maxWorkers=1 --no-file-parallelism --pool=threads --cache false --reporter=dot --reporter=json --outputFile="$round/vitest.json"   >"$round/console.log" 2>&1 || rc=$?
printf '%s\n' "$rc" > "$round/exit-code"
printf '%s\n' "$round"
cat "$round/console.log"
exit "$rc"
