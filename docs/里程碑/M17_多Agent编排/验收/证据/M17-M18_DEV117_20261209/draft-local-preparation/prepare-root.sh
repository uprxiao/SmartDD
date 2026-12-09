#!/bin/sh
# Creates fresh local-only test data root and copies exact independently
# reviewed runtime bytes. Does not start App, listener, process, or model.
set -eu
umask 077
P=/private/tmp/willyou-dev117-draft-local.5lo9GM/prep
[ "$(cd "$P" && pwd -P)" = "$P" ]
cd "$P"
shasum -a 256 -c runtime-files.sha256 >&2
R="$(mktemp -d /private/tmp/willyou-dev117-draft-local.5lo9GM/local-draft-XXXXXX)"
[ "$(cd "$R" && pwd -P)" = "$R" ]
while IFS= read -r f; do install -m 600 "$P/$f" "$R/$f"; done < "$P/runtime-files.txt"
install -m 600 "$P/runtime-files.sha256" "$R/runtime-files.sha256"
for d in userData cli-home p1 p2 tmp working controller-home controller-tmp relay-home relay-tmp; do mkdir -m 700 "$R/$d"; done
cd "$R"
shasum -a 256 -c runtime-files.sha256 >&2
printf '%s\n' "$R"
