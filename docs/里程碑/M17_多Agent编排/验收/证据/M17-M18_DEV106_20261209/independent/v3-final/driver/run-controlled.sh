#!/bin/bash
set -euo pipefail
R=$(cd "$(dirname "$0")/.." && pwd -P)
case "$R" in /private/tmp/willyou-dev106-git-scope-*) ;; *) exit 84;; esac
M=/private/tmp/willyou-bot-development.g3HVpS/DEV106-candidate-v3-source-manifest.json
python3 - "$R" "$M" <<'PY'
import sys,json,pathlib,hashlib
r=pathlib.Path(sys.argv[1]);m=pathlib.Path(sys.argv[2]);s=r/'source';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert str(r.resolve())==str(r)
assert sha(m)=='84129d819caf28c66f9f8eff749563d77ad50b5940e053137c8f8f739bea3129'
entries=json.loads(m.read_text());entries=entries['overlay']+entries['approvedAssets'];assert len(entries)==len({v['path'] for v in entries})==377
for row in entries:assert sha(s/row['path'])==row['sha256'],row['path']
assert sha(s/'src/main/core/bots/dev106-git-candidate-scope.test.ts')=='27e2d15ff6c71bba71b9ecb0c77893c7e91b3ed6a5ce40108cf3e2dd14c8b65b'
assert (r/'evidence/typecheck.log').is_file() and (r/'evidence/typecheck.log').stat().st_size==0
for k in ['home','tmp','cache','xdg-config','xdg-cache','xdg-data']:
 d=r/k;assert d.is_dir() and d.resolve()==d and not list(d.iterdir()),k
assert not (r/'evidence/test-run.log').exists()
assert not (s/'.git').exists()
(r/'evidence/runtime-preflight.json').write_text(json.dumps({'frozenPaths':377,'testSHA':sha(s/'src/main/core/bots/dev106-git-candidate-scope.test.ts'),'sourceManifest':sha(m),'cleanIsolatedRuntimeDirs':['home','tmp','cache','xdg-config','xdg-cache','xdg-data'],'gitCommands':'only fixture-owned ordinary local Git; no remote, no installer; no product model/native/application','mismatch':'read-only verifier only, never submit'},indent=2)+'\n')
PY
cd "$R/source"
# Standard test runner starts Electron in RUN_AS_NODE mode, not an App.
set +e
/usr/bin/env -i HOME="$R/home" TMPDIR="$R/tmp" PATH='/Users/liubu/.local/bin:/usr/bin:/bin' XDG_CONFIG_HOME="$R/xdg-config" XDG_CACHE_HOME="$R/xdg-cache" XDG_DATA_HOME="$R/xdg-data" WILLYOU_TEST_CACHE_DIR="$R/cache" WY_DEV106_EVIDENCE_DIR="$R/evidence" NODE_DISABLE_COMPILE_CACHE=1 GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0 GIT_OPTIONAL_LOCKS=0 /Users/liubu/.local/bin/node scripts/run-tests.mjs src/main/core/bots/dev106-git-candidate-scope.test.ts --reporter=verbose --maxWorkers=1 >"$R/evidence/test-run.log" 2>&1
code=$?
set -e
printf '%s\n' "$code" > "$R/evidence/test-run.exit-code"
cat "$R/evidence/test-run.log"
exit "$code"
