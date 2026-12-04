#!/bin/bash
# LIVE replay can consume provider quota. Do not run from historical authorization.
set -euo pipefail
if [[ "${1:-}" != --authorized-live ]]; then
 echo 'This replay may issue 3 actual model prompts; explicit CURRENT user authorization is required. No execution.' >&2;exit 2
fi
input="${2:?frozen input dir}"
repo="${3:?repo containing approved native helper}"
bin="${4:?exact installed native Codex binary}"
mode="${5:-final}"
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-reasoning-replay.XXXXXX)"
mkdir -p "$base/bin" "$base/out" "$base/runtime"
cp "$repo/out/native/willyou-process-identity" "$base/bin/"
[[ "$(shasum -a 256 "$base/bin/willyou-process-identity"|awk '{print $1}')" = "$(awk '{print $1}' "$artifact/native-helper.sha256.txt")" ]]
[[ "$(shasum -a 256 "$bin"|awk '{print $1}')" = "$(awk '{print $1}' "$artifact/codex-binary.sha256.txt")" ]]
cp "$artifact/prior-configured-route.json" "$artifact/prior-native-result.json" "$base/"
if [[ "$mode" = blocked-preflight ]];then attempt=001; else attempt=002;fi
# Existing authorized env only; no credential file reads. Python redacts all receipts.
python3 "$artifact/attempt-$attempt/reasoning_probe.py" --root "$base" --out "$base/out" --input "$input" --native "$bin" --helper "$base/bin/willyou-process-identity"
echo "Private synthetic diagnostics only at $base/out"
