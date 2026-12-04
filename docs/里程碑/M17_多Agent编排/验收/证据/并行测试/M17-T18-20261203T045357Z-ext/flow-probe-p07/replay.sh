#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:?provide a new output directory}"
if [ -e "$out" ]; then echo "Refusing to overwrite existing evidence output" >&2; exit 1; fi
(cd "$here" && shasum -a 256 -c baseline.sha256.txt)
mkdir -p "$out"
node "$here/probe.mjs" "$out" | tee "$out/assertions.txt"
