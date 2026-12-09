#!/bin/zsh
set -eu
base=/private/tmp/willyou-m14-stage6.WRvdST
driver="$base/g02/a09-elicitation/scenario.mjs"
[[ "$#" -eq 5 && "$1" == attempt-<-> ]]
[[ "$4" == (form|url) && "$5" == (yes|no) ]]
[[ "$2" =~ '^[a-f0-9]{40}$' && "$3" =~ '^[a-f0-9]{64}$' ]]
bundle="$base/package/mac-arm64/WillYou.app"
out="$base/g02/$1"
test ! -e "$out"
test ! -e "$out.console.log"
test "$(pwd -P)" = "$base/source"
test "$(git rev-parse HEAD)" = "$2"
test "$(shasum -a 256 "$bundle/Contents/Resources/app.asar" | cut -d ' ' -f1)" = "$3"
if lsof -nP -iTCP:3425 -sTCP:LISTEN || lsof -nP "$bundle/Contents/MacOS/WillYou"; then exit 125; fi
node --check "$driver"
node "$base/source/scripts/lib/check-cdp-expressions.mjs" "$driver"
env -i PATH="$PATH" LANG=en_US.UTF-8 M14_A09_MODE="$4" M14_A09_GATE="$5" node "$driver" "$out" "$bundle" "$2" "$3" > "$out.console.log" 2>&1
jq -e '.passed==true and .exit.code==0 and .exit.signal==null and .rendererErrors==[]' "$out/result.json" >/dev/null
