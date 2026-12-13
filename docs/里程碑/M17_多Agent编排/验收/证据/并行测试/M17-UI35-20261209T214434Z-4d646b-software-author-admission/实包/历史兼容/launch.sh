#!/bin/sh
set -eu
case "${WY_A033_EXEC:-}" in /private/tmp/M17-UI35-20261209T214434Z-4d646b-software-author-admission/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou) ;; *) exit 23 ;; esac
exec "$WY_A033_EXEC" '--proxy-server=http://127.0.0.1:1' '--proxy-bypass-list=127.0.0.1;localhost'  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' "$@"
