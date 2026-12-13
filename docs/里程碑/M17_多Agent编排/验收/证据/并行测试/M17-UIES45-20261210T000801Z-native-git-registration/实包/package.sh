#!/bin/zsh
set -eu
test_root='/private/tmp/M17-A027-production-registration.q7H1CnUC'
ts='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/rustup/toolchains/1.92.0-aarch64-apple-darwin/bin'
[[ -x "$ts/rustc" && -x "$ts/cargo" && ! -e "$test_root/package" ]]
cd "$test_root/build-source"
env -i PATH="$test_root/pnpm-bin:$ts:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" "$ts/rustc" --version > "$test_root/package-toolchain.txt"
env -i PATH="$test_root/pnpm-bin:$ts:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" "$ts/cargo" --version >> "$test_root/package-toolchain.txt"
grep -q '^rustc 1\.92\.0 ' "$test_root/package-toolchain.txt"
set +e
env -i PATH="$test_root/pnpm-bin:$ts:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$test_root/pkg-home" TMPDIR="$test_root/pkg-tmp" LANG=en_US.UTF-8 CARGO_NET_OFFLINE=true npm_config_offline=true npm_config_manage_package_manager_versions=false SMARTDD_SIGN=0 node scripts/release/build.mjs --dir --output-dir "$test_root/package" > "$test_root/package.txt" 2>&1
suite_code=$?
printf '%s\n' "$suite_code" > "$test_root/package.exit"
tail -22 "$test_root/package.txt"
exit "$suite_code"
