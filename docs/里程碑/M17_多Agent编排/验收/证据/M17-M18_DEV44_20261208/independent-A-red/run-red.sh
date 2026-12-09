#!/bin/sh
# Exact recorded red invocation. Run only in a fresh private exact source copy/evidence path after authorization.
set -eu
D=/private/tmp/willyou-dev41-a005-b022-X4HSjt
NODE=$(command -v node)
cd "$D/frozen-source"
exec env -i PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$D/test-home" TMPDIR="$D/test-tmp" XDG_CACHE_HOME="$D/test-cache" WILLYOU_TEST_CACHE_DIR="$D/test-cache/vite" WY_DIRECT_CLOSURE_RED_EVIDENCE="$D/direct-closure-actual-replay.json" HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 ALL_PROXY=http://127.0.0.1:1 NO_PROXY=localhost,127.0.0.1 "$NODE" scripts/run-tests.mjs src/main/core/bots/plan-service.test.ts -t 'A005 single actual lead must receive exactly one original terminal-linked delivery continuation' --reporter=verbose --reporter=json --outputFile.json="$D/direct-closure-vitest-replay.json"
