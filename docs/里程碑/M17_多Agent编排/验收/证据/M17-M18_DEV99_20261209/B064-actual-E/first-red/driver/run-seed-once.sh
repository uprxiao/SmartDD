#!/bin/sh
set -eu
ROOT=/private/tmp/willyou-b064-dev99-E.hYGwgR
[ "${B064_ALLOW_SEED:-}" = DEV99-one-new-private-seed ]
[ ! -e "$ROOT/userData" ] && [ ! -e "$ROOT/ordinary" ] && [ ! -e "$ROOT/evidence/actual.exit" ] && [ ! -e "$ROOT/source/b064-dev99-e-bundle/worker.mjs" ]
[ "$(/usr/bin/shasum -a 256 "$ROOT/evidence/package-lock.json" | /usr/bin/awk '{print $1}')" = fd0f0977d6caa5851957a0332f06343131c4e307b740ecb89e47a132a3cb2801 ]
cd "$ROOT/source"
# Build only this independent seed worker, never production or packaged App.
/usr/bin/env -i PATH=/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME="$ROOT/seed-home" TMPDIR="$ROOT/seed-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore NODE_ENV=test /Users/liubu/.local/bin/node b064-dev99-e-build.mjs > "$ROOT/evidence/build.log.txt" 2>&1 || { code=$?; printf '%s\n' "$code" > "$ROOT/evidence/build.exit"; exit "$code"; }
printf '0\n' > "$ROOT/evidence/build.exit"
[ -f "$ROOT/source/b064-dev99-e-bundle/worker.mjs" ]
/usr/bin/env -i PATH=/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME="$ROOT/seed-home" TMPDIR="$ROOT/seed-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore B064_ROOT="$ROOT" B064_SEED_AUTHORIZED=DEV99-one-new-private-seed SMARTDD_USER_DATA="$ROOT/userData" ELECTRON_RUN_AS_NODE=1 "$ROOT/source/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" b064-dev99-e-bundle/worker.mjs > "$ROOT/evidence/actual.out" 2>&1 || { code=$?; printf '%s\n' "$code" > "$ROOT/evidence/actual.exit"; exit "$code"; }
printf '0\n' > "$ROOT/evidence/actual.exit"
