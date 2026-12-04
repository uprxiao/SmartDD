#!/bin/bash
set -euo pipefail
d="$(cd "$(dirname "$0")" && pwd)"
m="${1:?local Matt root}"; p="${2:?local PStack root}"; out="${3:?new output}"
PYTHONDONTWRITEBYTECODE=1 python3 "$d/verify-saved.py" "$d" "$m" "$p" "$out"
cmp "$out" "$d/verify-saved-001.json"
