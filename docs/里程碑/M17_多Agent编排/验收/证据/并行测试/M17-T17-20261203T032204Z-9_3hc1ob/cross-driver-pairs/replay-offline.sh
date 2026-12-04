#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="${1:?new output path}"
PYTHONDONTWRITEBYTECODE=1 python3 "$here/verify-pairs.py" "$here" "$out"
cmp "$out" "$here/verify-001.json"
