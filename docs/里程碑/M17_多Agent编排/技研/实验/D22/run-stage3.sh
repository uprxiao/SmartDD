#!/bin/zsh
# Stage3 launch-only shell; the exact same host-loop owns both start and continue.
# Run from repo root with a new private D22 scenario root. No runtime state editing.
set -u
root="${1:?private scenario root required}"
[[ "$root" == /private/tmp/willyou-d22-* && -d "$root" && -f "$root/scenario.json" ]] || exit 2
driver="docs/里程碑/M17_多Agent编排/技研/实验/D22"
[[ ! -f "$root/evidence/setup.json" ]] || exit 2
fingerprint() {
  shasum -a 256 "$driver/host-loop.probe.test.ts" "$driver/host-state.mjs" "$driver/native-config.mjs" "$driver/ledger.mjs" "$driver/plan-ledger.mjs" "$driver/mcp-stdio.mjs" "$driver/preflight/runtime-policy.mjs" "$driver/review-scope.mjs" "$driver/review-test-scope.json"
}
fingerprint > "$root/driver-before.txt"
D22_ROOT="$root" D22_OP=start WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron node_modules/vitest/vitest.mjs run --config "$driver/vitest.config.mjs" "$driver/host-loop.probe.test.ts" > "$root/start.txt" 2>&1
start_rc=$?
printf '%s\n' "$start_rc" > "$root/start-exit.txt"
if [[ ! -f "$root/evidence/crash-seam.json" ]]; then
  printf '%s\n' "$start_rc" > "$root/exit.txt"
  exit "$start_rc"
fi
# The host itself wrote crash seam and issued SIGKILL before this process accepts
# the predeclared simulated user continue. Unknown old inputs are not reissued here.
[[ "$start_rc" != 0 ]] || exit 3
fingerprint > "$root/driver-continue.txt"
cmp "$root/driver-before.txt" "$root/driver-continue.txt" || exit 4
D22_ROOT="$root" D22_OP=continue WILLYOU_TEST_CACHE_DIR="$root/cache" ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron node_modules/vitest/vitest.mjs run --config "$driver/vitest.config.mjs" "$driver/host-loop.probe.test.ts" > "$root/continue.txt" 2>&1
rc=$?
printf '%s\n' "$rc" > "$root/exit.txt"
exit "$rc"
