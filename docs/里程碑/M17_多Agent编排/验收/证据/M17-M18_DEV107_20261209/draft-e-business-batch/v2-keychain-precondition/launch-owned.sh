#!/bin/zsh
set -u
umask 077
T=/private/tmp/willyou-dev107-draft-e.IxIv1k
[[ -d "$T/home" && -d "$T/userData" && ! -e "$T/userData/smartdd.db" && ! -e "$T/relay-ready.json" && ! -e "$T/owned-relay-close-request.txt" ]] || exit 2
NODE=/Users/liubu/.local/bin/node
WY_DEV107_REAL_AUTHORIZED=approved-exact-synthetic-drafts-and-six-summary-only "$NODE" "$T/one-group-guarded-relay.mjs" --one-authorized-batch > "$T/relay.log" 2>&1 &
relayPID=$!
print -r -- "$relayPID" > "$T/relay-child-pid.txt"
request_close(){ print -r -- 'normal owned child relay close after driver' > "$T/owned-relay-close-request.txt"; }
trap 'request_close' EXIT
env -i PATH=/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 TZ=Asia/Singapore TMPDIR="$T/tmp" WY_DEV107_DRAFT_E=fresh-exact-app-draft-batch "$NODE" "$T/driver.mjs" --actual-batch > "$T/driver.log" 2>&1
driverRC=$?
print -r -- "$driverRC" > "$T/driver.exit"
request_close
wait "$relayPID"
relayRC=$?
print -r -- "$relayRC" > "$T/relay.exit"
tail -c 1500 "$T/driver.log"
print -r -- "owned relay exit $relayRC"
if [[ "$driverRC" -ne 0 || "$relayRC" -ne 0 ]]; then exit 1; fi
exit 0
