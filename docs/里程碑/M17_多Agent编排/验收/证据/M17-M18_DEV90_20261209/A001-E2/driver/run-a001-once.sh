#!/bin/sh
# One explicitly approved isolated ordinary QA run only. Never use old failed/unknown roots.
set -eu
P='/private/tmp/willyou-a001-dev87.jfv2hg'
D="$P/driver"
[ "${1:-}" = 'approved-own-a001' ]
[ "${2:-}" = "$(/usr/bin/shasum -a 256 "$D/root-a001-run.mjs" | /usr/bin/awk '{print $1}')" ]
[ "${3:-}" = "$(/usr/bin/shasum -a 256 "$D/audit-a001-actual.py" | /usr/bin/awk '{print $1}')" ]
[ ! -e "$D/actual.exit" ] && [ ! -e "$P/actual-e" ] && [ ! -e "$D/actual.stdout" ]
[ "$(/usr/bin/shasum -a 256 "$P/userData/smartdd.db" | /usr/bin/awk '{print $1}')" = '6fe134bfb7a091d44b02aa2db6cad204b138017b6202876a5542f31c90e04352' ]
if /usr/sbin/lsof -nP -iTCP:3425 -sTCP:LISTEN > "$D/actual-port-pre.stdout" 2> "$D/actual-port-pre.stderr"; then exit 33; else n=$?; [ "$n" = 1 ] && [ ! -s "$D/actual-port-pre.stdout" ] && [ ! -s "$D/actual-port-pre.stderr" ]; fi
T=$(/usr/bin/mktemp -d /private/tmp/willyou-a001-actual-ui.XXXXXX)
printf '%s\n' "$T" > "$D/actual-tmp-path.txt"
set +e
/usr/bin/env -i PATH='/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin' HOME="$P/home" TMPDIR="$T" LANG='en_US.UTF-8' TZ='Asia/Singapore' A001_PRIVATE_ORDINARY='DEV87-own-a001-two-benign-children-only' /Users/liubu/.local/bin/node "$D/root-a001-run.mjs" actual > "$D/actual.stdout" 2> "$D/actual.stderr"
status=$?
printf '%s\n' "$status" > "$D/actual.exit"
cat "$D/actual.stdout" "$D/actual.stderr"
exit "$status"
