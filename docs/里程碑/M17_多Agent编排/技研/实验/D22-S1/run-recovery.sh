#!/bin/zsh
# Start and continue the identical controlled D22-S1 candidate loop.
set -u
root="${1:?private root required}"
[[ "$root" == /private/tmp/willyou-d22-s1-* && -d "$root" && -f "$root/scenario.json" ]] || exit 2
base="docs/里程碑/M17_多Agent编排/技研/实验"
driver="$base/D22-S1"
[[ ! -f "$root/evidence/setup.json" ]] || exit 2
fingerprint() {
  shasum -a 256 "$root/scenario.json" "$driver/host-loop.probe.test.ts" "$driver/vitest.config.mjs" "$driver/run-recovery.sh" "$base/D21/team.json" "$base/D22/host-state.mjs" "$base/D22/native-config.mjs" "$base/D22/ledger.mjs" "$base/D22/plan-ledger.mjs" "$base/D22/mcp-stdio.mjs" "$base/D22/preflight/runtime-policy.mjs" "$base/D22/review-scope.mjs"
  find "$driver/fixture" -type f ! -name '*.pyc' | sort | while IFS= read -r file; do shasum -a 256 "$file"; done
}
fingerprint > "$root/driver-before.txt"
D22_ROOT="$root" D22_OP=start WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron node_modules/vitest/vitest.mjs run --config "$driver/vitest.config.mjs" "$driver/host-loop.probe.test.ts" > "$root/start.txt" 2>&1
rc=$?
printf '%s\n' "$rc" > "$root/start-exit.txt"
if [[ ! -f "$root/evidence/crash-seam.json" ]]; then printf '%s\n' "$rc" > "$root/exit.txt"; exit "$rc"; fi
[[ "$rc" != 0 ]] || exit 3
fingerprint > "$root/driver-continue.txt"
cmp "$root/driver-before.txt" "$root/driver-continue.txt" || exit 4
D22_ROOT="$root" D22_OP=continue WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron node_modules/vitest/vitest.mjs run --config "$driver/vitest.config.mjs" "$driver/host-loop.probe.test.ts" > "$root/continue.txt" 2>&1
rc=$?
printf '%s\n' "$rc" > "$root/exit.txt"
exit "$rc"
