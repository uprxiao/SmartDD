#!/bin/bash
set -euo pipefail
d="$(cd "$(dirname "$0")" && pwd)"; matt="${1:?local Matt root}"; out="${2:?new output}"
PYTHONDONTWRITEBYTECODE=1 python3 "$d/verify-saved.py" "$d" "$matt" "$out"
cmp "$out" "$d/verify-001.json"
