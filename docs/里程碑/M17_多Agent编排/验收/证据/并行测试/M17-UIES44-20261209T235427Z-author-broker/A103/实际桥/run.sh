#!/bin/zsh
set -eu

round_root=/private/tmp/willyou-a027-mcp-bridge.VcPUpIUX
mkdir -p "$round_root/home" "$round_root/tmp" "$round_root/cache"
cd "$round_root/source"
exec /usr/bin/env -i \
  HOME="$round_root/home" TMPDIR="$round_root/tmp" PATH=/opt/homebrew/bin:/usr/bin:/bin \
  LANG=en_US.UTF-8 WILLYOU_A027_MCP_ROOT="$round_root" WILLYOU_TEST_CACHE_DIR="$round_root/cache" \
  GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_TERMINAL_PROMPT=0 GIT_ALLOW_PROTOCOL= \
  /opt/homebrew/bin/node scripts/run-tests.mjs \
  src/main/core/applications/__tests__/a027-managed-mcp-reads.private.test.ts \
  --maxWorkers=1 --reporter=default --reporter=json --outputFile.json="$round_root/vitest.json"
