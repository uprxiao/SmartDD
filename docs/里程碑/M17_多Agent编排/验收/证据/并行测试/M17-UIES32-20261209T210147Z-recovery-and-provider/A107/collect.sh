#!/bin/bash
umask 077
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root"
date -u +%FT%TZ > start.utc
/bin/bash run.sh > run.log 2>&1 &
pid=$!
printf '%s\n' "$pid" > runner.pid
wait "$pid"
rc=$?
printf '%s\n' "$rc" > run.exit
date -u +%FT%TZ > end.utc
exit "$rc"
