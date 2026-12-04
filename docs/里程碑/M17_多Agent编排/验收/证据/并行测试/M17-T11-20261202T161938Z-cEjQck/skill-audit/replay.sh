#!/bin/bash
# Read-only metadata and classification replay. No third-party commands or Skills run.
set -euo pipefail
repo="${1:?repository path}"
input="${2:?frozen R0.3/T0.11/A0.10/round8 input directory}"
here="$(cd "$(dirname "$0")" && pwd -P)"
r5="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE"
output="$(mktemp -d /private/tmp/m17-r9-skill-audit-replay.XXXXXX)"
(cd "$input"; shasum -a 256 -c "$here/frozen-document-inputs.sha256.txt")
(cd "$r5"; shasum -a 256 -c "$here/r5-inputs.sha256.txt")
cp "$here/attempt-003/"{audit.py,role-evidence.json} "$output/"
set +e
python3 "$output/audit.py" --out "$output" --r5-inventory "$r5/source-audit-attempt-002/result.json" --r5-pack "$r5/pack-attempt-004/result.json" --meta "$output/role-evidence.json" --frozen-input "$input" > "$output/stdout.txt" 2> "$output/stderr.txt"
rc=$?
echo "$rc" > "$output/exit.txt"
cat "$output/stdout.txt" "$output/stderr.txt"
if [[ "$rc" = 0 ]]; then cmp "$output/result.json" "$here/attempt-003/result.json" || rc=$?; fi
echo "Replay retained in $output (exit=$rc)"
exit "$rc"
