#!/bin/bash
# Verify only retained receipts and owned synthetic fixture; no provider call or native launch.
set -euo pipefail
repo="${1:?SmartDD repository}"
public="${2:?R11 provenance artifact directory}"
input="${3:?frozen R11 input directory}"
here="$(cd "$(dirname "$0")" && pwd -P)"
root="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试"
r9="$root/M17-T11-20261202T161938Z-cEjQck/skill-audit"
r4="$root/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/claude-attempt-001"
(cd "$r9"; shasum -a 256 -c "$here/r9-inputs.sha256.txt")
(cd "$r4"; shasum -a 256 -c "$here/r4-route-inputs.sha256.txt")
(cd "$public"; shasum -a 256 -c "$here/r11-public-pin.sha256.txt")
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
tmp="$(mktemp -d /private/tmp/m17-adapted-role-receipt.XXXXXX)"
python3 "$here/verify_saved_role.py" --artifact "$here/attempt-001" --r9 "$r9/attempt-003/result.json" --provenance "$public/verify-002/result.json" --r4 "$r4" --out "$tmp/verified.json"
cmp "$tmp/verified.json" "$here/verify-002/verified.json"
rm -r "$tmp"
echo 'Retained native receipt, exact frozen synthetic Git tree and structured review verified; no model prompt issued.'
