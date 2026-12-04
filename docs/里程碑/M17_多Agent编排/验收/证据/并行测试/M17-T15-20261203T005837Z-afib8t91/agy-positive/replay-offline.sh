#!/bin/bash
# No model, native launch or official GET: replay verified receipt correlations only.
set -euo pipefail
repo="${1:?SmartDD repo}"
input="${2:?frozen R12 input}"
here="$(cd "$(dirname "$0")" && pwd -P)"
root="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试"
r4="$root/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/agy-attempt-001"
r11="$root/M17-T14-20261202T234337Z-caxe8a5v/agy"
(cd "$r4"; shasum -a 256 -c "$here/r4-inputs.sha256.txt")
(cd "$r11"; shasum -a 256 -c "$here/r11-inputs.sha256.txt")
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
tmp="$(mktemp -d /private/tmp/m17-r12-agy-offline.XXXXXX)"
python3 "$here/verify_receipt.py" --attempt "$here/attempt-001" --r4 "$r4" --r11 "$r11" --out "$tmp/flash.json"
python3 "$here/verify_pro_preflight.py" --flash "$here/attempt-001" --pro "$here/attempt-002" --out "$tmp/pro.json"
cmp "$tmp/flash.json" "$here/verify-002/flash-verified.json"
cmp "$tmp/pro.json" "$here/verify-002/pro-verified.json"
rm -r "$tmp"
echo 'Offline receipts match. No remote generation or new catalog read.'
