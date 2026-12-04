#!/bin/bash
# Copies current candidate into an isolated replay directory; never reuses production/contact paths.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
case "$here" in /private/tmp/*) ;; *) echo "copy this evidence to a fresh private temporary directory before replay" >&2; exit 2;; esac
root="$(mktemp -d "$here/replay-runtime.XXXXXX")"
trap 'rm -rf -- "$root"' EXIT
mkdir "$root/launch"
cp "$here/launch_probe.py" "$here/compare_results.py" "$root/launch/"
cd "$root/launch"
python3 -I launch_probe.py a.json
python3 -I launch_probe.py b.json
python3 -I compare_results.py a.json b.json
