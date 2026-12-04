#!/bin/bash
set -euo pipefail
src="$(cd "$(dirname "$0")"; pwd -P)"
repo="$(cd "${1:?SmartDD repo path required}"; pwd -P)"
runtime="$(mktemp -d /private/tmp/m18-bot-contract-replay.XXXXXXXX)"
trap 'if [[ "$runtime" == /private/tmp/m18-bot-contract-replay.* ]]; then rm -rf -- "$runtime"; fi' EXIT
cp "$src/contract-probe.cjs" "$src/home-probe.py" "$src/m17-contract-fixture.sql" "$src/m18-contract-candidate.sql" "$runtime/"
electron="$repo/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
ELECTRON_RUN_AS_NODE=1 "$electron" "$runtime/contract-probe.cjs" "$repo" "$runtime/contract.json"
python3 "$runtime/home-probe.py" "$runtime/home.json"
python3 - "$src" "$runtime" <<'PY'
import sys,json,pathlib
s,r=map(pathlib.Path,sys.argv[1:])
a=json.loads((s/"result-001.json").read_text());b=json.loads((r/"contract.json").read_text())
for x in [a,b]:x["checks"][0]["evidence"]["oldSnapshot"]["rowsDigest"]="PRIVATE_RUNTIME_PATH_VARIANT"
assert a==b,"contract evidence mismatch"
assert (s/"home-result-001.json").read_bytes()==(r/"home.json").read_bytes(),"Home evidence mismatch"
print("27/27 independent replay; no native or model work invoked")
PY
