#!/bin/sh
# Requires independent immutable source-input.json made after coordinator freeze.
# Exactly one private test, run Electron's Node ABI *only*, not packaged App/GUI.
set -eu
P=/private/tmp/willyou-a028-green-prep-xk38qujp
[ "$(cd "$P" && pwd -P)" = "$P" ]
[ -f "$P/driver/source-input.json" ]
[ ! -e "$P/userData" ]
[ ! -e "$P/evidence/vitest.json" ]
/usr/bin/python3 - "$P" <<'PY'
import pathlib,json,hashlib,sys
p=pathlib.Path(sys.argv[1]);r=json.loads((p/'driver/source-input.json').read_text());root=p/'source'
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
assert r['frozenCandidateExecutionAuthorized'] is True
for name,expected in r['fullTreeFiles'].items():
 f=root/name;assert f.resolve()==f and sha(f)==expected, name
assert sha(root/r['fixture'])==sha(p/'driver/fixture.test.ts')==r['fixtureSHA256']
assert (root/'node_modules').resolve().as_posix()==r['dependencyRealpath']
assert all(not list((p/n).iterdir()) for n in ['home','xdg-config','xdg-data','xdg-cache','cache'])
print('immutable private source+fixture and empty isolated profile verified')
PY
cd "$P/source"
# No inherited provider environment, application credential home or user data.
# No actual native child/tool: the fixture uses a bounded, inert M14 carrier.
exec /usr/bin/env -i HOME="$P/home" TMPDIR="$P/tmp" TMP="$P/tmp" TEMP="$P/tmp" XDG_CONFIG_HOME="$P/xdg-config" XDG_DATA_HOME="$P/xdg-data" XDG_CACHE_HOME="$P/xdg-cache" PATH=/usr/bin:/bin:/usr/sbin:/sbin ELECTRON_RUN_AS_NODE=1 WILLYOU_TEST_CACHE_DIR="$P/cache" A028_GREEN_ROOT="$P" CI=1 "$P/source/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" "$P/source/node_modules/vitest/vitest.mjs" run src/main/core/bots/a028-missing-output-supplement-private.test.ts --pool=forks --maxWorkers=1 --reporter=default --reporter=json --outputFile.json="$P/evidence/vitest.json"
