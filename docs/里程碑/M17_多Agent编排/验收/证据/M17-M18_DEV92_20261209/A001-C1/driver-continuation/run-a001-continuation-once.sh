#!/bin/sh
# One explicitly approved isolated ordinary QA run only. Never use old failed/unknown roots.
set -eu
P='/private/tmp/willyou-a001-dev87.vhaQHq'
D="$P/driver-continuation"
[ "${1:-}" = 'approved-own-a001-new-only' ]
[ "${2:-}" = "$(/usr/bin/shasum -a 256 "$D/root-a001-continuation.mjs" | /usr/bin/awk '{print $1}')" ]
[ "${3:-}" = "$(/usr/bin/shasum -a 256 "$D/audit-a001-continuation.py" | /usr/bin/awk '{print $1}')" ]
[ ! -e "$D/actual.exit" ] && [ ! -e "$P/actual-continuation" ] && [ ! -e "$D/actual.stdout" ]
[ "$(/usr/bin/shasum -a 256 "$P/userData/smartdd.db" | /usr/bin/awk '{print $1}')" = '91e56ae004f9e199aab0536f9582f7fe29d6cd349aa8a7a5084b73a7cd3551c3' ]
if /usr/sbin/lsof -nP -iTCP:3425 -sTCP:LISTEN > "$D/actual-port-pre.stdout" 2> "$D/actual-port-pre.stderr"; then exit 33; else n=$?; [ "$n" = 1 ] && [ ! -s "$D/actual-port-pre.stdout" ] && [ ! -s "$D/actual-port-pre.stderr" ]; fi
T=$(/usr/bin/mktemp -d /private/tmp/willyou-a001-actual-ui.XXXXXX)
printf '%s\n' "$T" > "$D/actual-tmp-path.txt"
set +e
/usr/bin/env -i PATH='/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin' HOME="$P/home" TMPDIR="$T" LANG='en_US.UTF-8' TZ='Asia/Singapore' A001_PRIVATE_CONTINUATION='DEV87-own-a001-completed-baseline-new-collaboration-only' /Users/liubu/.local/bin/node "$D/root-a001-continuation.mjs" actual > "$D/actual.stdout" 2> "$D/actual.stderr"
status=$?
printf '%s\n' "$status" > "$D/actual.exit"
cat "$D/actual.stdout" "$D/actual.stderr"
exit "$status"
