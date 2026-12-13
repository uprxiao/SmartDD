#!/bin/sh
set -eu
fixture_root=/private/tmp/willyou-a027-production-policy-workdir.hjDj4611
test -r "$fixture_root/adapter-ready.json"
test ! -e "$fixture_root/project"
/usr/bin/python3 "$fixture_root/fixture.py" prepare
cd "$fixture_root/source"
/usr/bin/env -i PATH=/usr/bin:/bin HOME="$fixture_root/home" TMPDIR="$fixture_root/tmp" WILLYOU_TEST_CACHE_DIR="$fixture_root/cache" WILLYOU_A027_PROJECTED_POLICY_ROOT="$fixture_root" ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile="$fixture_root/evidence/vitest.json" src/main/core/agent/drivers/a027-production-policy.private.test.ts
/usr/bin/python3 "$fixture_root/fixture.py" verify
