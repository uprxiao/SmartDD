# M17-T12 R10 DRIVER：真实原生 Codex 启动与角色绑定证据

冻结 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，R0.3/T0.12/A0.11/R9 全部核 SHA。复用 R9 合并候选三补丁，核全部合并 source SHA。实际使用的 `AgentRunService`、`AgentStore`、`CodexAppServerInstance`、`JsonlRpcPeer`、`MacProcessIdentityReader` 等源码逐一和 HEAD 原始文件完全相等；没有改生产实现或测试依赖。隔离运行实际本机已安装的原生 **codex-cli 0.171.0**，二进制 SHA 记录并核验。真实 disk SQLite 和 bundled migrations，private HOME/CODEX_HOME/cwd，macOS sandbox-exec `(version 1)(allow default)(deny network*)`，未使用个人账号、凭据或用户工作数据。实际 Codex driver 的原生 stdio/RPC 和 host process/binding/run 事务路径，与外部 raw peer 实验不同。

**隔离范围**：私有 driver spawn seam 只加 network-deny sandbox、原生进程 group 和被动 RPC frame SHA/字段观察。由于 host open 默认会读 optional modelCatalog，本实验单独关闭该实例可选 callback，modelCache 未提供；stdout 实际响应原样供真实 JsonlRpcPeer 消费、采集选定 metadata 和原 frame SHA，不伪造响应。stdin 方法 allowlist 只允许 initialize/initialized、skills/extraRoots/set、skills/list、thread/start/read/resume、thread/goal/get；0 forbidden RPC、0 account/auth/model/list/turn/command 调用、SQLite turns=0。注意实际 native thread/start 内部自动 WebSocket preconnect 在网络拒绝 sandbox 下日志明确失败（本机实际尝试但没有成功外部连接/模型响应），不能声称原生 CLI 从不尝试联网。实际 thread start/read 是空会话 metadata，不是 provider 实际模型／身份／成本证据。

## 实际冻结角色

从 R9 已选定的 `candidate-bindings.json`（全文件 SHA 核 R9 原清单，`68abd8af546db15778524f87b399422efedcd1b6124f43f3eb9c6d9f10f148e4`），选 planning（五个真实 Matt Skill + mandatory）与 worker（implement + mandatory）。用已审计的本地 pinned Git revision/stable source ID、R9 文件集合和逐文件 hash 从本地 Git blobs 重建两个真实 plain trees，逐个核本地 treeSHA 和许可 SHA，重建 exact mandatory fixture，不复制用户日常 Skill 库、不执行任何上游 Skill 说明、脚本或资源。每轮开始/结束核全部文件集合及 hash（支持文件均含）；保留 pack receipts，不入库第三方原文。

- planning bindingSHA: `201f25280dbd80fb20a11de16845a3dc7b7798d66f8fac6b26f5cb7a99870094`
- worker bindingSHA: `d7b837afaf758b9d2ade672a0ec096bf112aad7f9ef82a2f6cb256e33d87e5fe`

## 红测与两次最终复验

| attempt | 原始结果及含义 |
|---|---|
| 001 | 1/4 断言绿，3 红（原 nativeProjectSkillRoots 预期拒绝成立；额外只读 observer 的 thread/read includeTurns=true 返回 -32601 `list_turns is not supported yet`）。保留原脚本／RPC 错误。只纠正观察读取为 includeTurns=false metadata；后者本身不能证明历史列表为空。 |
| 002 | 2/4 绿，2 红：真实同 scope 和换角色的默认 host 空线程恢复都没成功（实际 goal/get 报 thread not found）；仍成功证明 fresh role digest distinct、排他守卫、whole-tree hash 守卫。保留要求真实 resume 成功的原始红，而非删掉结果。 |
| 003/004 | 同一最终源码，两次各 5/5。绿色包括原失败归类的真实性断言，**不是空 session 恢复成功**。每轮实际 13 个 native process，6 个成功新建空 thread、7 个实际失败/拒绝；所有 13 个独立 process exit+close code 0；真实 root birth/group、host run/binding/SQLite 均核。 |

| ID | 真实事实 | 证据边界／结论 |
|---|---|---|
| D01 | 同 task/profile/cwd/stateRoot/compatibility 但没有 role binding SHA：fresh planning 真实 thread/start、read metadata、host native_id 已登记；原 exact scope 与改 worker roots 两次 host 选择 **同 binding/hash**，generation 1→2→3；真正 default restore 调用 actual thread/goal/get，都返回 -32600 thread not found，没发送 resume；退出后实际 rollout path 不存在。 | 证实 host legacy continuation 身份不含角色。如果 Native 本来的上下文持久化可用，错误复用风险需设计解决；**本空 session 不能证实实际不同角色在同一可恢复 native thread 成功继续**，不得从 DB 历史 native_id 推断 restore。 |
| D02 | 同 task/profile/cwd/stateRoot，把 R9 portable roleBindingSHA 放实际 `compatibility`（实验 host input）；planning/worker 两 role digest 形成不同 continuation hash/binding、实际 fresh thread ID 不同，另新 task 即使同 worker digest 仍新 binding/native session。按实际 name/path、mandatory、native catalog 核，readOnly/never/networkAccess=false，actual empty thread/start turns=[]；同 digest restore 仍 goal/get error。 | 证明候选 fresh role binding 与 host 持有/身份实际链路；非真实续轮、角色执行/模型独立、非严格排他隔离。 |
| D03 | 只传 selected skillRoots，所有 selected role/mandatory 的 enabled name/path 完全准确，另一 role 非选项不出现，但 unrelated project native Skill 和 native 系统 Skills 仍可见；同入口同时传 nativeProjectSkillRoots 时，原真实 driver 守卫因 unrelated 项目 Skill 启用拒绝该次启动，未发送 thread/start/resume。 | “指定集合加载”与“排他隔离”不同；原有独立 standalone 守卫不能直接用于要求保留项目其他 Skill 的 M17。 |
| D04 | 私有 planning 的支持文件 DEEPENING.md 加一个无害 hash marker：仅 native name/path 校验，真实空 thread/start 仍成功；相同变化下实际 host integration.beforeThreadOpen 全文件集合/SHA guard 在 native skills/list 后、thread/start 前拒绝。恢复原文，全部角色 treeSHA 重新一致。 | 实际本机 driver 现有 name/path 元数据不是 whole package integrity。候选 beforeThreadOpen guard 为实验 host 闭包，未进入生产生命周期或运行期每次使用证明。 |
| D05 | **单独且显式 TEST-ONLY** 关闭已知无目标／零 turn fixture 的 optional goal capability，仅为观察 native resume 本身，不改变原 D01 default 路径或主产品。fresh empty thread 无 rollout，同/变角色的 native skills/extraRoots/list 真实挂入指定 scope，beforeThreadOpen 全树核通过，实际 thread/resume 各自发送同历史 native_id，都返回 -32600 `no rollout found for thread id`。 | 确认阻塞不只是 host goal 查询；本 CLI 零 turn empty thread 在进程关闭后不具可恢复 rollout。没有做 thread/inject、turn/start、制造历史或跳过实际运行中目标守卫；不建议产品禁 goal 验证。真实可恢复上下文内角色变更效果、权限隔离仍未验证。 |

所有实际成功启动，host SQLite 记录 task/run/generation/binding/registered pid + actual birth，native read exact thread ID，root group live；正常 close 收到真实 exit+close，native group stopped，`AgentRunService.drainNativeGroup` true。D01 另外对精确已停止根做一次受控 unknown 组证明注入（非本机自然故障）验证 drainNativeGroup 返回 false，恢复真实 MacProcessIdentityReader 才 true。整个四轮 **40 个真实 native root** 逐个有实际出生身份与退出证明；最终独立批量核验全部 stopped。原 native pgrp 证明仅确切启动组，不推论通用人工 terminal session/所有历史后代（R8 限制仍适用）。无命令工具执行、真实模型、账号/审批或费用；正式通过 0，未选择 D04。

