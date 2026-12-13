#!/bin/bash
set -eu
umask 077
root=/private/tmp/willyou-a033-package-history.ZnqTtr9z
mode="${1:-}"
if [[ "$mode" != --reference-preflight && "$mode" != --preflight && "$mode" != --execute ]]; then exit 2; fi
exec /usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" LANG=en_US.UTF-8 WY_A033_RUN=isolated-only   /opt/homebrew/bin/node "$root/driver.mjs" "$@"
