#!/bin/bash
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root"
date -u +%FT%TZ > wire.start.txt
/bin/bash run-wire.sh > wire.log 2>&1 &
pid=$!
printf '%s\n' "$pid" > wire.pid
wait "$pid"
rc=$?
printf '%s\n' "$rc" > wire.exit
date -u +%FT%TZ > wire.end.txt
exit "$rc"
