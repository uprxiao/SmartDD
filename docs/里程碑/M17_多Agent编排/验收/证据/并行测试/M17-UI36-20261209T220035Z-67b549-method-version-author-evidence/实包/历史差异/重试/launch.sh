#!/bin/sh
set -eu
private_root=/private/tmp/willyou-b034-objects.lNHCXUFP
[ "$HOME" = "$private_root/home" ]
[ "$SMARTDD_USER_DATA" = "$private_root/userData" ]
[ "$SMARTDD_CLI_HOME" = "$private_root/cli" ]
[ "$TMPDIR" = "$private_root/tmp" ]
case "$WY_B034_EXEC" in /private/tmp/*/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou) ;; *) exit 2 ;; esac
exec "$WY_B034_EXEC" "$@" --proxy-server=http://127.0.0.1:1 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' --disable-background-networking
