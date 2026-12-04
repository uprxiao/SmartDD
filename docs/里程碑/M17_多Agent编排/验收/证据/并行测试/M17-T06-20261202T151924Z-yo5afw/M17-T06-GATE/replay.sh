#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd -P)"
REPO="$(cd "$1" && pwd -P)"
INPUT="$(cd "$2" && pwd -P)"
P="$(mktemp -d /private/tmp/m17-gate-replay.XXXXXX)"
B="$P/gate"
mkdir -p "$P/input" "$B"/{home,tmp,attempt-005,bin,freeze/src/main/core/applications,freeze/src/main/db,freeze/src/shared}
for n in SHA256.txt A0.5.md R0.3.md T0.6.md round3.md; do cp "$INPUT/$n" "$P/input/$n"; done
(cd "$P/input" && shasum -a 256 -c SHA256.txt)
for f in src/main/core/applications/coordinator-lock.ts src/main/core/applications/process-identity.ts src/main/db/gate-binding.ts src/shared/applications.ts; do
  git -C "$REPO" show "0fb65a2cd972a753c5fe87bb8611605684d72bf7:$f" > "$B/freeze/$f"
done
cp "$HERE/attempt-005/"{gate-probe.cjs,production-frozen-source-sha256.txt,helper-sha256.txt} "$B/attempt-005/"
cp "$REPO/out/native/willyou-process-identity" "$B/bin/"
(cd "$B/freeze" && shasum -a 256 -c "$B/attempt-005/production-frozen-source-sha256.txt")
(cd "$B/bin" && shasum -a 256 -c "$B/attempt-005/helper-sha256.txt")
ELECTRON="$(cd "$REPO" && node -e 'process.stdout.write(require("electron"))')"
env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$B/home" TMPDIR="$B/tmp/" ELECTRON_RUN_AS_NODE=1 NODE_PATH="$REPO/node_modules" "$ELECTRON" "$B/attempt-005/gate-probe.cjs" "$B" "$REPO" > "$B/attempt-005/stdout.txt" 2>&1
cat "$B/attempt-005/stdout.txt"
echo "Replay evidence: $B/attempt-005"
