#!/bin/bash
# Recheck archived public object receipts + exact local files. No new network and no model calls.
set -euo pipefail
repo="${1:?SmartDD repository}"
input="${2:?R11 frozen input dir}"
here="$(cd "$(dirname "$0")" && pwd -P)"
r9="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/skill-audit"
(cd "$r9"; shasum -a 256 -c "$here/r9-inputs.sha256.txt")
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
python3 "$here/verify-saved.py" --artifact "$here" --r9-result "$r9/attempt-003/result.json"
