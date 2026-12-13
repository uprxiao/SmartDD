set -eu
case "$1" in red|green|combined|full|regression) ;; *) exit 3;; esac
d=/private/tmp/willyou-private-checkout-8s1ouxm0
base="$d/$1-res"
mkdir "$base"
mkdir "$base/tmp" "$base/home" "$base/cache"
cd "$d/$1"
env -i LANG=en_US.UTF-8 PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME="$base/home" TMPDIR="$base/tmp" XDG_CACHE_HOME="$base/cache" WILLYOU_TEST_CACHE_DIR="$base/cache/vite" ELECTRON_RUN_AS_NODE=1 /private/tmp/willyou-review-blocked-build.apb6alhi/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/main/core/bots/native-profile-qualification.test.ts --maxWorkers=1 --no-file-parallelism --pool=threads --no-color src/main/core/agent/git-workspaces.test.ts src/main/core/bots/plan-service.test.ts src/main/core/agent/delegation-service.test.ts src/main/core/bots/missing-output-supplement-regression.test.ts src/main/core/bots/codex-metering-regression.test.ts > "$base/output.log" 2>&1
