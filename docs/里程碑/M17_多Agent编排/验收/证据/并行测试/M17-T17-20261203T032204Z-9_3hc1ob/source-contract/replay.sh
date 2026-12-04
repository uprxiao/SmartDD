#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="${1:?repo}"; input="${2:?frozen input}"; matt="${3:?matt root}"; pstack="${4:?pstack root}"; out="${5:?new result path}"
e="$repo/docs/里程碑/M17_多Agent编排/验收/证据/并行测试"
r11="$e/M17-T14-20261202T234337Z-caxe8a5v/provenance/verify-001/result.json"
r9="$e/M17-T11-20261202T161938Z-cEjQck/skill-audit/attempt-003/result.json"
python3 "$here/audit.py" --matt "$matt" --pstack "$pstack" --frozen "$input" --r11 "$r11" --r9 "$r9" --choices "$here/choices.json" --out "$out"
