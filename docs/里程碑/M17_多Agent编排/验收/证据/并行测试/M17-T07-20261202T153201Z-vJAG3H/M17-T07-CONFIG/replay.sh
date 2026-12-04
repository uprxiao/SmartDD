#!/bin/bash
# Isolated pre-development candidate only.
set -euo pipefail
SELF="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "${1:?repository root}" && pwd)"
INPUT="$(cd "${2:?frozen research input directory}" && pwd)"
HEAD=0fb65a2cd972a753c5fe87bb8611605684d72bf7
ROOT="$(mktemp -d /private/tmp/m17-r5-config-replay.XXXXXX)"
B="$ROOT/config"
mkdir -p "$ROOT/input" "$B"/{home,tmp,attempt-001,freeze/drizzle/meta,freeze/src/main/db}
cp "$INPUT"/*.md "$INPUT/SHA256.txt" "$ROOT/input/"
git -C "$REPO" show "$HEAD:src/main/db/migrations.ts" > "$B/freeze/src/main/db/migrations.ts"
git -C "$REPO" show "$HEAD:drizzle/meta/_journal.json" > "$B/freeze/drizzle/meta/_journal.json"
git -C "$REPO" ls-tree -r --name-only "$HEAD" drizzle | grep -E '^drizzle/[^/]+\.sql$' | while IFS= read -r p; do git -C "$REPO" show "$HEAD:$p" > "$B/freeze/$p"; done
(cd "$B/freeze" && find . -type f | LC_ALL=C sort | xargs shasum -a 256 > "$B/attempt-001/production-source-sha256.txt")
cmp "$B/attempt-001/production-source-sha256.txt" "$SELF/attempt-005/production-source-sha256.txt"
cp "$SELF/attempt-005/config-probe.cjs" "$SELF/attempt-005/candidate-config.sql" "$B/attempt-001/"
E="$(cd "$REPO" && node -e 'process.stdout.write(require("electron"))')"
printf 'private_replay_root=%s\n' "$ROOT"
env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$B/home" TMPDIR="$B/tmp/" ELECTRON_RUN_AS_NODE=1 "$E" "$B/attempt-001/config-probe.cjs" "$B" "$REPO" > "$B/attempt-001/stdout.txt" 2>&1
cat "$B/attempt-001/stdout.txt"
printf 'evidence=%s\n' "$B/attempt-001"
