#!/bin/zsh
set -eu
umask 077
D=/private/tmp/willyou-dev109-b023.1NnA0Y
[[ -d "$D/userData" && -d "$D/actual-ui-home" && -d "$D/actual-ui-tmp" && ! -e "$D/actual" && -f "$D/evidence/driver-plan.json" && "$(cat "$D/evidence/driver-plan.exit")" = 0 ]] || exit 2
exec env -i PATH=/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 TZ=Asia/Singapore TMPDIR="$D/actual-ui-tmp" WY_DEV109_B023_ACTUAL=approved-exact-owned-offline-b023 /Users/liubu/.local/bin/node "$D/driver-b023.mjs" --run-owned-b023
