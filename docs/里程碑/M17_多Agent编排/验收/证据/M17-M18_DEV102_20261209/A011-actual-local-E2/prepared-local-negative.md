# A011/B006 DEV101 新独立 E2 本机负向候选（仅纯准备）

旧 E1 永久释放，不访问或重发其物理根。旧原 actual HTTP403、未到资格原红与独立 source expected proof 已公开归档 `A011-actual-local-red`；本轮是另全新根 `/private/tmp/willyou-a011-dev101-local-negative-e2-e0mkv0zt`、空HOME/userData/TMP、新合成项目/role marker/provider/team/错误 sentinel 和未来产品生成的UUID。所有产品前置及 UI 代码与 E1 精确同 SHA `33d2172e…078f`，使用明确已验的 DEV101 372路径 frozen源和原实包（不是正在开发的后续新包）。

**唯一实质修正：**当前 canonical 本机 Magpie、Claude `api-key` 源真实 `providerTargetForTool` 选择公开本机 `magpie-claude`、`auth` 使用 `x-api-key`；新 guard 精确只接受这一 header，无 bearer/双头/裸magpie/其它工具/任意认证。两个 stage 仍同一已知当前本机 endpoint、同一固定 model、固定 route、相同所有原系统/工具/正文/体积/owner/次数谓词。纯差异核实：旧 policy 除该 auth函数/注释外 byte-identical；relay 除新固定合成响应ID和准确说明外 byte-identical。无业务或权限扩张。

- 真现行 `verifyProviderModel`（冻结源码完整原函数，仅内存 request seam）生成 exact URL/body/public header；同一生成 envelope 经归档旧 guard 红、新 guard 绿，裸/双/Bearer拒。原真正 production SSE parser 用新夹具 exact ping bytes 实际纯内存解析成功，`available,attempts=1,failures=0`，并非真实 connectivity。原 `runtimeConnection→agent-launch-plan→claude-managed-relay` 当代接口连贯锁：同源 api-key env 与原转发 header；**实际 SDK 请求额外字段仍未观察**，系统/body/工具等旧严格谓词不变；未知就拒绝，严禁猜测/宽松或原请求重发。
- 仅允许 `POST 127.0.0.1:3425/v1/messages` 固定合规 wy_ping streaming 200 一次；`POST .../v1/messages?beta=true` 真实原UI一次资格首请求返回固定无害 HTTP400 一次。其余（含 count_tokens）拒绝。首400已证前的任何保护红立即停，不冒资格诊断、不得重试；首400后如有SDK额外主动请求保护拒，只读观察原安全失败，绝不追加响应/动作。无外部/代理/实际账号或真实密钥。
- 被验真实 UI：本轮新项目 Bots→团队→指定单成员→模型与 Skills→验证原生能力→确认实际调用并验证（一次）。预期只读原唯一 `failed`、安全detail「已配置传输端返回 HTTP 400（仅响应状态，具体错误原因未核）」、`proofDigest=null`、0真实资格/业务Work/Run/Task/secret、原固定raw sentinel不入DB/UI。原生产背景启动 metadata不代替资格。驱动负责 lock terminal + 正常退出，执行者核全部原物理资源。
- 新鲜检查：42/42、36/36，现行源码真实pure envelope与exact SSE、12动态表达式编译、CDP 0 fail、3主进程label/15 cleanup，原3425只读lsof1空。本准备未启动任何 App、listener、CLI/native或实际HTTP。该组只可能补 A011/B006 负向E局部，不是整例。若这次再在既定两响应外红，保留并停止此分支，转别组。

## 单次资源分配后，由协调者执行

```sh
P='/private/tmp/willyou-a011-dev101-local-negative-e2-e0mkv0zt'
I='DEV101-A011-B006-local-negative-E2-e0mkv0zt'
N='/Users/liubu/.local/bin/node'
LP='/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin'
# 原3425独立为空，再用受控原工具句柄运行
/usr/bin/env -i PATH="$LP" HOME="$P/home" TMPDIR="$P/ui-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore WY_A011_LOCAL_APPROVED="$I" "$N" "$P/relay/run-local-fixture.mjs" --execute-once
# 另一受控工具句柄：核同原listener PID，strict 127.0.0.1:3425，relay-state listenerReady/locked-precondition/0traffic，三空根仍无DB；然后唯一运行
/usr/bin/env -i PATH="$LP" HOME="$P/home" TMPDIR="$P/ui-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore WY_A011_LOCAL_APPROVED="$I" "$N" "$P/driver/run-a011-e.mjs" --execute-once
```

启动资源若不合或工具拒绝直接停。两句柄均由协调者记录真实PID/birth、端口、退出状态和DB holder/sidecars，不处理其它owner。等待此轮完成不重新打开任何原业务。
