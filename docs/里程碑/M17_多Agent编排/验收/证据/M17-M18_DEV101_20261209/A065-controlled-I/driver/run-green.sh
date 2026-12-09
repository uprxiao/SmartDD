#!/bin/sh
# Exact single independent controlled numeric fixture via Electron Node ABI.
# No App/CLI/native process/model/provider or original business root.
set -eu
P=/private/tmp/willyou-a065-codex-metering-prep-IL9C8DH8
[ "$(cd "$P" && pwd -P)" = "$P" ]
[ -f "$P/driver/source-input.json" ]
[ ! -e "$P/userData" ]
[ ! -e "$P/evidence/vitest.json" ]
/usr/bin/python3 - "$P" <<'PY'
import pathlib,json,hashlib,sys
p=pathlib.Path(sys.argv[1]);r=json.loads((p/'driver/source-input.json').read_text());root=p/'source';sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
assert r['frozenCandidateExecutionAuthorized'] is True
for name,expected in r['fullTreeFiles'].items():
 f=root/name;assert f.resolve()==f and sha(f)==expected,name
assert sha(root/r['fixture'])==sha(p/'driver/fixture.test.ts')==r['fixtureSHA256'] and (root/'node_modules').resolve().as_posix()==r['dependencyRealpath']
assert all(not list((p/n).iterdir()) for n in ['home','xdg-config','xdg-data','xdg-cache','cache'])
assert json.loads((p/'evidence/candidate-static-typecheck.json').read_text())['diagnostics']==[]
print('immutable frozen candidate+private fixture, clean isolated HOME/XDG and type proof verified')
PY
cd "$P/source"
exec /usr/bin/env -i HOME="$P/home" TMPDIR="$P/tmp" TMP="$P/tmp" TEMP="$P/tmp" XDG_CONFIG_HOME="$P/xdg-config" XDG_DATA_HOME="$P/xdg-data" XDG_CACHE_HOME="$P/xdg-cache" PATH=/usr/bin:/bin:/usr/sbin:/sbin ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$P/cache" A065_CODEX_METERING_ROOT="$P" CI=1 "$P/source/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" "$P/source/node_modules/vitest/vitest.mjs" run src/main/core/bots/a065-codex-metering-private.test.ts --pool=forks --maxWorkers=1 --reporter=default --reporter=json --outputFile.json="$P/evidence/vitest.json"
