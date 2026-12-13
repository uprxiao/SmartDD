#!/bin/sh
set -eu
case "${1-}" in
  run1|run2|run3|control|phase2) ;;
  *) echo 'Expected a fresh named run'; exit 2;;
esac
root=/private/tmp/willyou-a039-conflict.kw7_6yyn
out="$root/evidence/$1"
mkdir -m 700 "$out"
mkdir -m 700 "$out"/cache "$out"/home "$out"/tmp "$out"/results
cd "$root/source"
runtime=/private/tmp/willyou-review-blocked-build.apb6alhi/package/mac-arm64/WillYou.app/Contents/MacOS/WillYou
run_node() {
  /usr/bin/env -i PATH=/usr/bin:/bin LANG=en_US.UTF-8 HOME="$out/home" CFFIXED_USER_HOME="$out/home" TMPDIR="$out/tmp" XDG_CACHE_HOME="$out/cache" ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$out/cache" WILLYOU_A021_A038_PRIVATE_EVIDENCE="$out/results" "$runtime" "$@"
}
run_node -p 'JSON.stringify({abi:process.versions.modules,platform:process.platform,arch:process.arch,cache:process.env.WILLYOU_TEST_CACHE_DIR,home:process.env.HOME,tmp:process.env.TMPDIR})' > "$out/runtime.json"
test "$(run_node -p process.versions.modules)" = 146
pattern='a039-|A021/A038 dedicated integration dispatch contract: dedicated-work-ref'
case "$1" in
  control) pattern='A021/A038 dedicated integration dispatch contract: dedicated-work-ref' ;;
  phase2) pattern='a039-sealed-conflict' ;;
esac
date -u +'%Y-%m-%dT%H:%M:%SZ' > "$out/start"
set +e
run_node node_modules/vitest/vitest.mjs run src/main/core/bots/plan-service.test.ts --maxWorkers=1 --no-file-parallelism -t "$pattern" > "$out/vitest.log" 2>&1
result=$?
set -e
date -u +'%Y-%m-%dT%H:%M:%SZ' > "$out/end"
printf '%s\n' "$result" > "$out/vitest.exit"
tail -68 "$out/vitest.log"
exit "$result"
