#!/bin/sh
set -eu
exec /private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou \
 '--proxy-server=http://127.0.0.1:1' \
 '--proxy-bypass-list=127.0.0.1;localhost' \
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' \
 "$@"
