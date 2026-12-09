#!/bin/bash
set -u
cd /tmp/d15-stability
ROOT="$(pwd -P)"
EXE="/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
MODE="$1"; RUN="$2"
BASE="$ROOT/$RUN"; mkdir "$BASE" || exit 1
mkdir "$BASE/tmp"
env -i PATH="/usr/bin:/bin:/usr/sbin:/sbin" HOME="$ROOT/home" TMPDIR="$BASE/tmp" ELECTRON_RUN_AS_NODE=1 "${EXE}" "$ROOT/build/host-study.cjs" "$MODE" "$BASE" > "$BASE/host.log" 2>&1
rc=$?; printf '%s\n' "$rc" > "$BASE/status.txt"
tail -12 "$BASE/host.log"
exit $rc
