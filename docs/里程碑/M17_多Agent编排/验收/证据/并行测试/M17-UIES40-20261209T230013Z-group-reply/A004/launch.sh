#!/bin/sh
set -eu
case "${WY_A004_EXECUTABLE}" in
 /private/tmp/*/WillYou.app/Contents/MacOS/WillYou) ;;
 *) exit 69 ;;
esac
exec "${WY_A004_EXECUTABLE}" \
 '--disable-background-networking' \
 '--proxy-server=http://127.0.0.1:1' \
 '--proxy-bypass-list=127.0.0.1;localhost' \
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' \
 "$@"
