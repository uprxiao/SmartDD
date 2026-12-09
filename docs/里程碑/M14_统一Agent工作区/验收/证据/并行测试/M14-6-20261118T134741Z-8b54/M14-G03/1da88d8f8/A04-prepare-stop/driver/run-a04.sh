#!/bin/sh
set -eu
base=/private/tmp/willyou-m14-stage6.WRvdST
driver="$base/g03/prep-next/a04-prepare-verified"
[ "$#" -eq 3 ]
case "$1" in attempt-[0-9][0-9][0-9]) ;; *) exit 64 ;; esac
attempt="$base/g03/$1"
[ ! -e "$attempt" ]
[ -z "$(/usr/sbin/lsof -nP -iTCP:3425 -sTCP:LISTEN 2>/dev/null || true)" ]
[ "$(cat "$base/source-commit.txt")" = "$2" ]
[ "$(/usr/bin/shasum -a 256 "$base/package/mac-arm64/WillYou.app/Contents/Resources/app.asar" | cut -d ' ' -f 1)" = "$3" ]
cd "$base/source"
set +e
env -i PATH="$PATH" LANG=en_US.UTF-8 "$(command -v node)" "$driver/scenario.mjs" "$attempt" "$2" "$3"
result=$?
set -e
[ -z "$(/usr/sbin/lsof -nP -iTCP:3425 -sTCP:LISTEN 2>/dev/null || true)" ]
exit "$result"
