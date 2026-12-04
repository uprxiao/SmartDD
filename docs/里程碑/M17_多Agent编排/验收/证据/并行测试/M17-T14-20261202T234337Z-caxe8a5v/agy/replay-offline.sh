#!/bin/bash
# Never starts a native process or sends any model prompt. Only verify saved sanitized receipts.
set -euo pipefail
repo="${1:?SmartDD repository}"
here="$(cd "$(dirname "$0")" && pwd -P)"
old="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/agy-attempt-001"
(cd "$old"; shasum -a 256 -c "$here/r4-previous-inputs.sha256.txt")
out="$(mktemp -d /private/tmp/m17-r11-agy-offline-replay.XXXXXX)"
python3 "$here/verify_receipts.py" --old "$old" --attempt1 "$here/attempt-001" --attempt2 "$here/attempt-002" --out "$out"
cmp "$out/offline-verified.json" "$here/verify-002/offline-verified.json"
rm -r "$out"
echo 'Offline receipt verification matches; no prompt emitted.'
