#!/bin/zsh
set -eu
suite=$(cd -- "$(dirname -- "$0")" && pwd -P)
[[ "$suite" == /private/tmp/M17-A027-writer-preflight.TVLbRf0C && ! -e "$suite/build-first" ]]
[[ -f "$suite/package.exit" && -f "$suite/package-smoke.exit" && -f "$suite/package-verification.json" ]]
[[ "$(cat "$suite/package.exit")" == 0 && "$(cat "$suite/package-smoke.exit")" == 0 ]]
mkdir "$suite/build-first"
for item in package package.txt package.exit package-verification.json package-smoke.txt package-smoke.exit; do
  mv "$suite/$item" "$suite/build-first/$item"
done
cp -p "$suite/overlay-final/src/main/core/agent/agent-run-service.ts" "$suite/build-source/src/main/core/agent/agent-run-service.ts"
(cd "$suite/build-source" && shasum -a 256 -c "$suite/overlay-final.sha256")
/usr/bin/codesign --verify --deep --strict -R '=anchor apple generic and identifier "org.libreoffice.script" and certificate leaf[subject.OU] = "7P5S3ZLCN7"' "$suite/build-source/out/native/libreoffice/LibreOffice.app"
/bin/zsh "$suite/package.sh"
/bin/zsh "$suite/check-package.sh"
