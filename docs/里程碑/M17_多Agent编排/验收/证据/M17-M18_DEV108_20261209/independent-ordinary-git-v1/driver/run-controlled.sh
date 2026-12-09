#!/bin/bash
set -euo pipefail
R=$(cd "$(dirname "$0")/.." && pwd -P)
case "$R" in /private/tmp/willyou-dev108-git-ordinary-*) ;; *) exit 84;; esac
python3 - "$R" <<'PY'
from pathlib import Path
import json,hashlib,sys
r=Path(sys.argv[1]);s=r/'source';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();m=r/'evidence/candidate-source-lock.json';assert sha(m)=='38c045a9b6f660e2e5e4bfab138bbc37e59666a00a835020a90e771ca3673439';rows=json.loads(m.read_text())['paths'];assert len(rows)==len({x['path'] for x in rows})==378
for x in rows:assert sha(s/x['path'])==x['sha256'],x['path']
assert sha(s/'src/main/core/bots/dev108-normal-linked-operations.test.ts')=='c1d569305ae9369e4941dd66a6312cb6c690c2997e08eeef9e8a7031d5027b58'
assert (r/'evidence/typecheck.log').is_file() and (r/'evidence/typecheck.log').stat().st_size==0
for k in ['home','tmp','cache','xdg-config','xdg-cache','xdg-data']:
 d=r/k;assert d.is_dir() and d.resolve()==d and not list(d.iterdir()),k
assert not (r/'evidence/test-run.log').exists() and not (s/'.git').exists()
(r/'evidence/runtime-preflight.json').write_text(json.dumps({'candidateLockSha256':sha(m),'exactPaths':378,'newTestSha256':'c1d569305ae9369e4941dd66a6312cb6c690c2997e08eeef9e8a7031d5027b58','isolatedRuntimeDirs':True,'ordinaryOwnedPlainText':True,'noUnfinishedCandidateSubmission':True,'noExternalNativeApp':True},indent=2)+'\n')
PY
cd "$R/source"
set +e
/usr/bin/env -i HOME="$R/home" TMPDIR="$R/tmp" PATH='/Users/liubu/.local/bin:/usr/bin:/bin' XDG_CONFIG_HOME="$R/xdg-config" XDG_CACHE_HOME="$R/xdg-cache" XDG_DATA_HOME="$R/xdg-data" WILLYOU_TEST_CACHE_DIR="$R/cache" WY_DEV106_EVIDENCE_DIR="$R/evidence" NODE_DISABLE_COMPILE_CACHE=1 GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL='' GIT_TERMINAL_PROMPT=0 GIT_OPTIONAL_LOCKS=0 /Users/liubu/.local/bin/node scripts/run-tests.mjs src/main/core/bots/dev108-normal-linked-operations.test.ts --reporter=verbose --maxWorkers=1 >"$R/evidence/test-run.log" 2>&1
code=$?
set -e
printf '%s\n' "$code" > "$R/evidence/test-run.exit-code"
cat "$R/evidence/test-run.log"
exit "$code"
