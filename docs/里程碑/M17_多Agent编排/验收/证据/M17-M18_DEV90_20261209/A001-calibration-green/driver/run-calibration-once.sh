#!/bin/sh
set -eu
P='/private/tmp/willyou-a001-readonly-calibration.pPtKHF'
R='/private/tmp/willyou-bot-development.g3HVpS/DEV87-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'
test ! -e "$P/userData"
test ! -e "$P/evidence/worker.exit"
set +e
/usr/sbin/lsof -nP -iTCP:3425 -sTCP:LISTEN > "$P/evidence/lsof-before.txt" 2>&1
LS=$?
set -e
test "$LS" = 1 && test ! -s "$P/evidence/lsof-before.txt"
test "$(shasum -a 256 "$R" | awk '{print $1}')" = dd1a56e4520f751389fdf44c9a4c215af9e90906c9b49ac70b3a2793252d636c
cd "$P/source"
set +e
env -i HOME="$P/home" TMPDIR="$P/tmp" PATH=/usr/bin:/bin:/usr/sbin:/sbin A001_READONLY_CALIBRATION_ROOT="$P" ELECTRON_RUN_AS_NODE=1 "$R" "$P/source/calibration-bundle/worker.mjs" > "$P/evidence/worker.stdout" 2> "$P/evidence/worker.stderr"
EC=$?
set -e
printf '%s\n' "$EC" > "$P/evidence/worker.exit"
exit "$EC"
