#!/bin/sh
set -eu
exec /private/tmp/M17-A027-git-author-policy.NR1Pvkmo/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou --proxy-server=http://127.0.0.1:1 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' "$@"
