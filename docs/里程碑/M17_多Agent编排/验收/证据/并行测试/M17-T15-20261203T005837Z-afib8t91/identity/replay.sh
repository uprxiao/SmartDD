#!/bin/bash
# Two tiny LIVE configured API completions may consume quota. Fresh explicit
# CURRENT authorization needed; historical permission does not auto-run this.
set -euo pipefail
if [[ "${1:-}" != --authorized-live ]];then echo 'No execution: explicit CURRENT authorization required.' >&2;exit 2;fi
input="${2:?frozen input directory}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-identity-replay.XXXXXX)"
mkdir -p "$base/out"
cp "$artifact/prior-rj-configured-route.json" "$base/"
# Same fixed approved origins; this uses existing env names only. No key file reads.
python3 "$artifact/attempt-002/identity_probe.py" --root "$base" --out "$base/out" --input "$input"
echo "Selected metadata in $base/out"
