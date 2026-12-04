#!/bin/bash
# Offline exact synthetic Git/test replay only; no model/session/provider operations.
set -euo pipefail
artifact="$(cd "$(dirname "$0")" && pwd -P)"
base="$(mktemp -d /private/tmp/m17-rework-offline.XXXXXX)"
mkdir -p "$base/home"
export HOME="$base/home" TMPDIR="$base/home" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null PYTHONDONTWRITEBYTECODE=1
git clone -q "$artifact/fixture-sources/synthetic-fixture.bundle" "$base/repo"
cd "$base/repo"
old=$(<"$artifact/attempt-001/base-commit.txt")
new=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["newCommit"])' "$artifact/attempt-002/result.json")
test_policy='(version 1)(allow default)(deny file-write*)(allow file-write* (literal "/dev/null"))'
git checkout --detach -q "$old"
cmp rebate.py "$artifact/fixture-sources/rebate-base.py"
set +e
/usr/bin/sandbox-exec -p "$test_policy" /usr/bin/python3 "$artifact/fixture-sources/test_rebate.py" "$base/repo/rebate.py"
red=$?
set -e
[[ "$red" = 1 ]]
git checkout --detach -q "$new"
cmp rebate.py "$artifact/fixture-sources/rebate-tested.py"
/usr/bin/sandbox-exec -p "$test_policy" /usr/bin/python3 "$artifact/fixture-sources/test_rebate.py" "$base/repo/rebate.py"
echo "Offline exact red/green reproduced; isolated fixture at $base"
