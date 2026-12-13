#!/bin/sh
set -eu
root=/private/tmp/willyou-a73-shared-path.l6ymtr50
cd "$root"
exec /usr/bin/env -i PATH="/usr/bin:/bin:/opt/homebrew/bin" LANG=en_US.UTF-8 HOME="$root/home" TMPDIR="$root/tmp" XDG_CACHE_HOME="$root/cache" /opt/homebrew/bin/node "$root/node_modules/vitest/vitest.mjs" run --config "$root/vitest.config.ts"
