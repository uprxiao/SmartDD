#!/bin/bash
# No model, native launch or official GET: replay only original saved receipts.
set -euo pipefail
repo="${1:?SmartDD repo}"
input="${2:?frozen R13 input}"
here="$(cd "$(dirname "$0")" && pwd -P)"
root="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试"
r4="$root/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/agy-attempt-001"
r11="$root/M17-T14-20261202T234337Z-caxe8a5v/agy"
r12="$root/M17-T15-20261203T005837Z-afib8t91/agy-positive"
r12aud="$root/M17-T15-20261203T005837Z-afib8t91/audit"
(cd "$r4"; shasum -a 256 -c "$here/r4-inputs.sha256.txt")
(cd "$r11"; shasum -a 256 -c "$here/r11-inputs.sha256.txt")
(cd "$r12"; shasum -a 256 -c "$here/r12-inputs.sha256.txt")
(cd "$r12aud"; shasum -a 256 -c "$here/r12-catalog-input.sha256.txt")
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
tmp="$(mktemp -d /private/tmp/m17-r13-agy-offline.XXXXXX)"
python3 "$here/verify_sequence.py" --artifact "$here" --r4 "$r4" --r11 "$r11" --r12 "$r12" --out "$tmp/verified.json"
cmp "$tmp/verified.json" "$here/verify-002/verified.json"
rm -r "$tmp"
echo 'Offline receipt correlations match; no remote or model replay.'
