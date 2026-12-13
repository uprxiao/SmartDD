#!/bin/sh
set -eu
private_root=/private/tmp/willyou-b034-objects.lNHCXUFP
[ "$#" -eq 3 ]
mode=$1
case "$mode" in --preflight|--seed) ;; *) exit 2 ;; esac
source_root=$2
case "$source_root" in /private/tmp/M17-UI36-20261209T220035Z-67b549-method-version-author-evidence/source|/private/tmp/*/build-source) ;; *) exit 2 ;; esac
[ "$(cd "$source_root" && pwd -P)" = "$source_root" ]
package_report=$3
case "$package_report" in "${source_root%/*}/package-verification.json"|/private/tmp/M17-UI35-20261209T214434Z-4d646b-software-author-admission/package-verification.json) ;; *) exit 2 ;; esac
[ -r "$source_root/src/main/core/bots/git-object-identity.ts" ]
[ -x "$source_root/node_modules/.bin/vitest" ]
[ -f "$source_root/resources/bot-methods/manifest.json" ]
source_digest=$(/usr/bin/shasum -a 256 "$source_root/src/main/core/bots/git-object-identity.ts" "$source_root/src/main/core/bots/m14-git-artifact-authority.ts" | /usr/bin/shasum -a 256 | /usr/bin/cut -d ' ' -f1)
package_exe=$(/opt/homebrew/bin/node --input-type=module -e 'import fs from "node:fs";import path from "node:path";import assert from "node:assert/strict";const report=process.argv[1],v=JSON.parse(fs.readFileSync(report));const app=path.join(path.dirname(report),"package/mac-arm64/WillYou.app");assert.equal(fs.realpathSync(v.appPath),app);assert.equal(v.smoke.sqlite,"passed");const hash=(await import("node:crypto")).createHash("sha256").update(fs.readFileSync(path.join(app,"Contents/Resources/app.asar"))).digest("hex");assert.equal(hash,v.asarSha256);console.log(path.join(app,"Contents/MacOS/WillYou"))' "$package_report")
[ -x "$package_exe" ]
/opt/homebrew/bin/node --check "$private_root/b034-newfixture.test.ts"
if [ "$mode" = --preflight ]; then
  /usr/bin/printf 'fixture source %s\nverified package %s\nsource-only pin %s\n' "$source_root" "$package_exe" "$source_digest"
  exit 0
fi
[ ! -e "$private_root/source" ]
[ ! -e "$private_root/userData" ]
[ ! -e "$private_root/prepared.json" ]
/bin/cp -cR "$source_root" "$private_root/source"
fixture="$private_root/source/src/main/core/bots/private-b034-publication.test.ts"
/bin/cp "$private_root/b034-newfixture.test.ts" "$fixture"
cd "$private_root/source"
/usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$private_root/home" CFFIXED_USER_HOME="$private_root/home" TMPDIR="$private_root/tmp" WILLYOU_TEST_CACHE_DIR="$private_root/test-cache" WY_DEV21_ROOT="$private_root" WY_B034_FROZEN_SOURCE_SHA256="$source_digest" ELECTRON_RUN_AS_NODE=1 HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 ALL_PROXY=http://127.0.0.1:1 NO_PROXY=localhost,127.0.0.1 GIT_ALLOW_PROTOCOL= GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 "$package_exe" node_modules/vitest/vitest.mjs run src/main/core/bots/private-b034-publication.test.ts --maxWorkers=1 --reporter=json --outputFile="$private_root/evidence/seed-vitest.json"
[ -s "$private_root/prepared.json" ]
/usr/bin/python3 "$private_root/db-audit.py" >"$private_root/evidence/prepared-db.json"
