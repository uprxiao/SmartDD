#!/bin/zsh
# Controller only. Do not run in the preparation directory.
set -u
umask 077
T="$(cd -- "$(dirname -- "$0")" && pwd -P)"
case "$1" in
 --preflight) [[ "$T" == /private/tmp/willyou-dev116-native-batch.iBtfBR/draft-preflight-* ]] || exit 2
              mode=preflight; driverMode=--keyboard-preflight; relayMode=--local-keyboard-preflight ;;
 --live) [[ "$T" == /private/tmp/willyou-dev116-native-batch.iBtfBR/draft-live-* ]] || exit 2
         mode=live; driverMode=--actual-batch; relayMode=--one-authorized-batch ;;
 *) exit 2 ;;
esac
for d in cli-home userData p1 p2 tmp relay-home relay-tmp; do [[ -d "$T/$d" && ! -L "$T/$d" ]] || exit 2; done
[[ ! -e "$T/userData/smartdd.db" && ! -e "$T/actual" && ! -e "$T/relay-ready.json" && ! -e "$T/owned-relay-close-request.txt" ]] || exit 2
NODE=/Users/liubu/.local/bin/node
if [[ "$mode" == preflight ]]; then
 env -i HOME="$T/relay-home" TMPDIR="$T/relay-tmp" PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 WY_DEV116_DRAFT_LOCAL=one-local-connectivity-only "$NODE" "$T/keyboard-preflight-relay.mjs" "$relayMode" >"$T/relay.log" 2>&1 &
 driverIntent=fresh-local-keyboard-preflight
 selected=renderer-keyboard
else
 [[ "${WY_DEV116_DRAFT_REAL_AUTHORIZED:-}" == approved-exact-synthetic-drafts-and-six-summary-only ]] || exit 2
 # Controller must supply only already authorized independent relay environment.
 # Actual upstream credential is never forwarded to the App/driver or in argv.
 HOME="$T/relay-home" TMPDIR="$T/relay-tmp" "$NODE" "$T/one-group-guarded-relay.mjs" "$relayMode" >"$T/relay.log" 2>&1 &
 driverIntent=fresh-exact-app-draft-batch
 selected="${WY_DEV116_DRAFT_SELECT_MODE:-native-foreground}"
fi
relayPID=$!
print -r -- "$relayPID" >"$T/relay-child-pid.txt"
request_close(){ print -r -- 'normal owned child relay close after driver' >"$T/owned-relay-close-request.txt"; }
trap 'request_close' EXIT
env -i PATH=/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 TZ=Asia/Singapore TMPDIR="$T/tmp" WY_DEV116_DRAFT_E="$driverIntent" WY_DEV116_DRAFT_SELECT_MODE="$selected" "$NODE" "$T/driver.mjs" "$driverMode" >"$T/driver.log" 2>&1
driverRC=$?
print -r -- "$driverRC" >"$T/driver.exit"
request_close
wait "$relayPID"
relayRC=$?
print -r -- "$relayRC" >"$T/relay.exit"
tail -c 1500 "$T/driver.log"
print -r -- "owned relay exit $relayRC"
[[ "$driverRC" -eq 0 && "$relayRC" -eq 0 ]] || exit 1
