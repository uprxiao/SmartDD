#!/bin/zsh
set -eu
umask 077
root=${0:A:h}
[[ "$root" == /private/tmp/willyou-native-writer-lab.* ]]
cd "$root/source"
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME="$root/home" TMPDIR="$root/tmp" WILLYOU_TEST_CACHE_DIR="$root/cache" WILLYOU_WRITER_CONSUMER="$root/production-git-consumer.json" WILLYOU_WRITER_OBSERVATION="$root/run-1796825669559975000/observations.json" WILLYOU_WRITER_RUNNER="$root/production-exact-verifier.json" node scripts/run-tests.mjs --maxWorkers=1 --reporter=default --reporter=json --outputFile="$root/production-git-consumer.vitest.json" src/main/core/bots/plan-service.test.ts -t 'exact safe sparse fixture commit'
