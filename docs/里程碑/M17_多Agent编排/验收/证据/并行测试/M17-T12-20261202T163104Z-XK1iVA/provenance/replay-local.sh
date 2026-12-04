#!/bin/bash
# Reproduce ONLY bounded local facts and blocked classification; no public network retry.
set -euo pipefail
repo="${1:?repository path}"
input="${2:?frozen R0.3/T0.12/A0.11/round9 input directory}"
here="$(cd "$(dirname "$0")" && pwd -P)"
r9="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/skill-audit"
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
(cd "$r9"; shasum -a 256 -c "$here/r9-inputs.sha256.txt")
b="$(mktemp -d /private/tmp/m17-r10-provenance-local-replay.XXXXXX)"
mkdir -p "$b/runtime/"{matt,pstack}"/home/config" "$b/out"
python3 "$here/verify_provenance.py" --out "$b/out" --runtime "$b/runtime" --r9-result "$r9/attempt-003/result.json" --frozen-input "$input" --fetch-summary "$here/attempt-001/fetch-summary.json"
python3 - "$here/verify-002/result.json" "$b/out/result.json" <<'PY'
import json,sys
x=json.load(open(sys.argv[1]));y=json.load(open(sys.argv[2]))
for j in (x,y):
 for s in j['results']:s.pop('actualBlockedRuntimeFacts',None)
assert x==y, 'bounded local facts drift'
print('Identical bounded local facts; public failure receipt reused, not a new network observation.')
PY
python3 "$here/verifier_selfcheck.py" --out "$b/out" --verifier "$here/verify_provenance.py"
echo "Replay metadata retained at $b/out"
