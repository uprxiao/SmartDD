#!/bin/bash
set -euo pipefail
repo="${1:?repository path}"
mode="${2:-core}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-r9-replay.XXXXXX)"
mkdir -p "$base/source" "$base/home" "$base/tmp" "$base/cache" "$base/attempt-replay"
git -C "$repo" archive 0fb65a2cd972a753c5fe87bb8611605684d72bf7 | tar -xf - -C "$base/source"
cp -cR "$repo/node_modules" "$base/source/node_modules"
cd "$base/source"
shasum -a 256 -c "$artifact/frozen-source.sha256.txt"
shasum -a 256 -c "$artifact/existing-test-source.sha256.txt"
patch -p1 < "$artifact/combined-final-candidate.patch"
patch -p1 < "$artifact/terminal-candidate.patch"
patch -p1 < "$artifact/r7-launch-candidate.patch"
shasum -a 256 -c "$artifact/merged-source.sha256.txt"
mkdir -p research out/native
cp "$repo/out/native/willyou-process-identity" out/native/
expected=$(awk '{print $1}' "$artifact/native-helper.sha256.txt"); actual=$(shasum -a 256 out/native/willyou-process-identity | awk '{print $1}')
[[ "$expected" = "$actual" ]]
cp "$artifact/regression.config.mjs" regression.config.mjs
config=regression.config.mjs; filter=(); extra=()
case "$mode" in
 core) attempt=001;;
 schedule) attempt=002;;
 skills-driver) attempt=003;;
 conditional-probe)
  attempt=004
  cp "$artifact/attempt-004/coordfix.probe.test.ts" research/coordfix.probe.test.ts
  cp "$artifact/attempt-004/reused-probe.config.mjs" reused-probe.config.mjs
  config=reused-probe.config.mjs
  filter=(research/coordfix.probe.test.ts -t 'C01 conditional|C03 conditional')
  ;;
 conditional-legacy|conditional-wallclock)
  attempt=005
  patch -p1 < "$artifact/attempt-005/test-wiring-only.patch"
  cmp src/main/core/agent/delegation-service.test.ts "$artifact/attempt-005/delegation-service.conditional.ts"
  if [[ "$mode" = conditional-wallclock ]]; then
    attempt=006;filter=(src/main/core/agent/delegation-service.test.ts -t 'actual FIFO holds a business approval over 61 seconds')
    extra=(M14_REVIEW_WALL_CLOCK=1 M14_REVIEW_WALL_CLOCK_RESULT="$base/attempt-replay/wall-clock.json")
  fi
  ;;
 typecheck)
  env -i PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin HOME="$base/home" TMPDIR="$base/tmp" ./node_modules/.bin/tsc --noEmit -p tsconfig.node.json
  exit $?
  ;;
 *) echo 'core|schedule|skills-driver|conditional-probe|conditional-legacy|conditional-wallclock|typecheck'; exit 2;;
esac
if [ "${#filter[@]}" -eq 0 ];then while IFS= read -r f;do filter+=("$f");done < "$artifact/attempt-$attempt/test-files.txt";fi
set +e
env -i PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin HOME="$base/home" TMPDIR="$base/tmp" SHELL=/bin/zsh WILLYOU_TEST_CACHE_DIR="$base/cache" M17_ATTEMPT="$base/attempt-replay" ELECTRON_RUN_AS_NODE=1 HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 ALL_PROXY=http://127.0.0.1:1 NO_PROXY=127.0.0.1,localhost npm_config_offline=true npm_config_audit=false npm_config_fund=false npm_config_update_notifier=false M14_LIVE=1 "${extra[@]}" ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron ./node_modules/vitest/vitest.mjs run --config "$config" --reporter=default --reporter=json --outputFile="$base/attempt-replay/vitest.json" "${filter[@]}" 2>&1 | tee "$base/attempt-replay/vitest.log.txt"
rc=${PIPESTATUS[0]}; echo "$rc" > "$base/attempt-replay/exit-code.txt"
echo "Private diagnostics at $base (exit $rc)"
exit "$rc"
