#!/bin/sh
set -eu
root=/private/tmp/willyou-python-runner-proof.RcIKZJ7e
test -d "$root/private-cwd"
cd "$root/private-cwd"
for name in xcode homebrew; do
 if test "$name" = xcode; then
  entry=/Applications/Xcode.app/Contents/Developer/usr/bin/python3
 else
  entry=/opt/homebrew/bin/python3.14
 fi
 # Resolve every launcher link without starting or needing either candidate.
 exe=$(/opt/homebrew/bin/node -e 'process.stdout.write(require("node:fs").realpathSync(process.argv[1]))' "$entry")
 printf '%s\n%s\n' "$entry" "$exe" >"$root/runs/$name.path"
 for mode in clean trap no-site; do
  (
   set +e
   if test "$mode" = clean; then
    /usr/bin/env -i HOME="$root/isolated-home" TMPDIR="$root/private-tmp" PATH=/usr/bin:/bin LANG=C LC_ALL=C \
        "$exe" -I -B "$root/tools/probe.py"
   else
    extra=
    if test "$mode" = no-site; then extra=-S; fi
    /usr/bin/env -i HOME="$root/isolated-home" TMPDIR="$root/private-tmp" PATH=/usr/bin:/bin LANG=C LC_ALL=C \
        PYTHONPATH="$root/trap-path" PYTHONHOME="$root/trap-path" PYTHONUSERBASE="$root/isolated-home/userbase" \
        "$exe" -I -B ${extra:+"$extra"} "$root/tools/probe.py"
   fi
   result=$?
   printf '%s\n' "$result" >"$root/runs/$name-$mode.exit"
  ) >"$root/runs/$name-$mode.json" 2>"$root/runs/$name-$mode.stderr"
 done
done
