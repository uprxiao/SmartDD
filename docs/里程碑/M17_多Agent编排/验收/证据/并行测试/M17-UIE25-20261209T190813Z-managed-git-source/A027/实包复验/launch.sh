#!/bin/sh
set -eu
exec /private/tmp/willyou-a027-git-source.7wgseCP4/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou \
 '--proxy-server=http://127.0.0.1:1' \
 '--proxy-bypass-list=127.0.0.1;localhost' \
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' \
 "$@"
