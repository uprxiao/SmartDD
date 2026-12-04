#!/bin/bash
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
case "$here" in /private/tmp/*) ;; *) echo "copy this evidence to a fresh private temporary directory before replay" >&2; exit 2;; esac
root="$(mktemp -d "$here/replay-runtime.XXXXXX")";trap 'rm -rf -- "$root"' EXIT
cp "$here/home_probe.py" "$here/compare_results.py" "$root/"
cd "$root"
python3 -I home_probe.py a.json
python3 -I home_probe.py b.json
python3 -I compare_results.py a.json b.json
