# M17 T05 migration probe (first attempt)

Candidate R3 verification only: the source runner and original migration SQL are taken from SmartDD HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7. This is a synthetic empty initial database seeded after all real production migrations; never opens an existing/user database. It does not obtain actual maintenance ownership, launch App UI, run model or invoke auth.

The TypeScript transpile adapts just Vite raw glob/journal inputs to frozen file literals. The script compares the original source body and adapted source byte-for-byte. This is a real production migration-runner invocation, not a Python reimplementation. Dependencies are read from already installed project modules, using Electron as Node to match better-sqlite3's ABI; no packages installed or network used.

Replay from repository root using a fresh `B` and private output directory; do not reuse this attempt output:
```sh
B="$(mktemp -d /private/tmp/m17-t05-r3.replay.XXXXXX)/migration"
mkdir -p "$B"/{home,tmp,cache,attempt-001,freeze/drizzle/meta,freeze/src/main/db}
git show 0fb65a2cd972a753c5fe87bb8611605684d72bf7:src/main/db/migrations.ts > "$B/freeze/src/main/db/migrations.ts"
git show 0fb65a2cd972a753c5fe87bb8611605684d72bf7:drizzle/meta/_journal.json > "$B/freeze/drizzle/meta/_journal.json"
git ls-tree -r --name-only 0fb65a2cd972a753c5fe87bb8611605684d72bf7 drizzle | grep -E '^drizzle/[^/]+\.sql$' | while IFS= read -r p; do git show "0fb65a2cd972a753c5fe87bb8611605684d72bf7:$p" > "$B/freeze/$p"; done
(cd "$B/freeze" && find . -type f | LC_ALL=C sort | xargs shasum -a 256 > "$B/attempt-001/production-source-sha256.txt")
# Copy the research frozen input directory (R0.3, T0.5, A0.4, round2 and SHA256.txt)
# into the parent of $B as input/, and copy this attempt's candidate-m17.sql
# and migration-probe.cjs scripts into $B/attempt-001.
E="$(node -e 'process.stdout.write(require("electron"))')"
env -i PATH=/usr/bin:/bin:/opt/homebrew/bin HOME="$B/home" TMPDIR="$B/tmp/" ELECTRON_RUN_AS_NODE=1 "$E" "$B/attempt-001/migration-probe.cjs" "$B" "$PWD" > "$B/attempt-001/stdout.txt" 2>&1
```

Preflight dependency read first checked whether esbuild was directly installed; module resolution failed (MODULE_NOT_FOUND), so switched to installed TypeScript transpileModule. No fixture launch or product test had occurred before switching. The probe itself completed first run 9/9. Exact dependency versions are in result.json. No fixture DB files retained after exit; cleanup evidence records this.
