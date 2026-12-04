#!/bin/bash
set -eu
repo="$(cd "$1" && pwd)"
here="$(cd "$(dirname "$0")" && pwd)"
case "$here" in /private/tmp/*) ;; *) echo "copy evidence into independent private directory first" >&2; exit 2;; esac
root="$(mktemp -d "$here/replay-runtime.XXXXXX")";trap 'rm -rf -- "$root"' EXIT
cp "$here/usage_probe.py" "$root/"
cd "$root"
python3 -I usage_probe.py "$repo" a.json
python3 -I usage_probe.py "$repo" b.json
cmp a.json b.json
shasum -a 256 a.json
