#!/bin/zsh
set -eu
root=$(cd -- "$(dirname -- "$0")" && pwd -P)
[[ ! -e "$root/package" && -L "$root/pnpm-bin/pnpm" && "$(cat "$root/package-pnpm-preflight.txt")" == '10.27.0' ]]
set +e
env -i PATH="$root/pnpm-bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$root/pkg-home" TMPDIR="$root/pkg-tmp" LANG=en_US.UTF-8 npm_config_offline=true npm_config_manage_package_manager_versions=false SMARTDD_SIGN=0 node "$root/resume-package.mjs" > "$root/package.txt" 2>&1
code=$?
printf '%s\n' "$code" > "$root/package.exit"
tail -10 "$root/package.txt"
exit "$code"
