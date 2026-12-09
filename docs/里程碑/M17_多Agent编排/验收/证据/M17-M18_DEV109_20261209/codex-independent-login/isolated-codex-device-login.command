#!/bin/zsh
set -eu
umask 077
scope=/private/tmp/willyou-dev109-codex-login.zI5DCT
for item in "$scope" "$scope/home" "$scope/state" "$scope/work" "$scope/tmp"; do
  [[ ! -L "$item" && "$(cd -P -- "$item" && pwd -P)" == "$item" && -d "$item" ]] || { print -u2 '隔离目录不匹配，停止。'; exit 1; }
done
[[ "$#" == 0 ]] || exit 2
[[ ! -e "$scope/device-started.txt" ]] || { print -u2 '已发行过一次设备登录；不重复。'; exit 2; }
print -r -- '一次新隔离 Codex 订阅登录。只在 CLI 提示的 OpenAI 官方页面输入设备码。不在聊天里发送密码、验证码或任何 Key。'
print -r -- '完成后请在此会话告诉助手，助手只核对隔离状态。'
print -r -- "$(date -u +%FT%TZ)" > "$scope/device-started.txt"
cd "$scope/work"
set +e
/usr/bin/env -i PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME="$scope/home" ZDOTDIR="$scope/home" CODEX_HOME="$scope/state" TMPDIR="$scope/tmp" LANG=en_US.UTF-8 /Users/liubu/.local/bin/codex -c 'cli_auth_credentials_store="file"' login --device-auth
rc=$?
print -r -- "$rc" > "$scope/device-exit.txt"
if [[ "$rc" == 0 ]]; then
 print -r -- '登录完成。请告诉助手“Codex 已登录”。'
else
 print -r -- '登录未完成；不要重复发行设备码，告诉助手当前结果。'
fi
exit "$rc"
