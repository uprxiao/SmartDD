# R7 Git 真实工作区生命周期联合候选实验 (W04 续证)

## 实际执行与边界
- R6 W04 反证：真实 worktree add 已发生但准备回执未到仍允许 Workflow active；需要分离物理工作副本和共享 Git 元数据身份，取得/释放覆盖实际作用前和作用后回执。冻 HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7、R5 conditional 私有补丁及 R6 证据 SHA、R0.3/T0.9/A0.8/round6 冻结 SHA 已核对。
- 使用真实 GitWorkspaces.create（含内部 prepareWorktree）、removeRegistered、真实 ScheduleStore.claim/begin/finish、ScheduleWorkspaces.prepare/cleanup、真实 AgentTaskService/AgentRunService/DelegationService/DirectoryQueue/SQLite。两个私有真实 repo，实际 Git 命令和真实 worktree refs/path。
- test-local MetaLane 以真实 `git rev-parse --path-format=absolute --git-common-dir`、realpath、dev/ino 作为共享元数据身份；`directoryIdentity` 作为物理工作副本身份。MetaLane 在实际方法前将 SQLite owner 置 held，直到实际 API 持久化 workspace/intent/occurrence/archived receipt 并核对后才 release；同 common-dir 上 M14/M16 受控 metadata 操作串行，R5 conditional 真实宿主 beforeDispatch 增加测试本地 guard 对已登记的 M17 metadata wait 先判断 ledger blocker。不扩大为所有普通工作副本/所有普通 turn 串行。
- 注入环节：GitWorkspaces constructor command 观测钩子；ScheduleWorkspaces 仅私有 git transport hook（等价调用原 runWorkspaceCommand），实际 prepare/cleanup 代码未改。真实 Git 命令由原 runWorkspaceCommand 执行，pre/post-effect 人为门闩及一个故意丢真实返回的注入分别留证。Agent DriverInstance 确定性离线，进程 identity/drain 属 fixture；ordinary 非元数据并行证明真实 host 服务调度，不是允许任意 native Git 命令未监管。没有网络/真实模型/日常数据；无正式生产代码改动。测试 fixture repo 无 JS 锁文件，实际 dependency 路径在旧回归单独执行。
- **未解决**：MetaLane 在私有单 host/单写连接内进行候选验证；未接全真实宿主所有写入口，不代表生产并发安全、完整 M14/M16 调度链、完整原生 group drain 或跨进程 owner 恢复。只证老受控 metadata→M17 的等待与同 common-dir 受控 metadata 互斥；未证反向 M17 active 后各业务入口获得互斥、普通 Agent 内自行调用 Git、直接用户 shell、分支/索引外部变更、替换 common-dir inode、实际 GitWorkspaces finalize/recoverIntents 联合协调、持续元数据排队公平性。no_effect 仅在受控调用中有明确未执行/失败且磁盘状态核对时成立；不能按单纯状态相等授权释放。unknown 仅实际 DB 第二只读连接复查，不冒充真正宿主重启/自动恢复。D04 仍待产品选择。

## 最终联合结果（1 个 Vitest，9 个可判定分段）
| 判据 | 实测 |
|---|---|
| G01 | 同 repo 主树及两 linked worktree common-dir 相同 dev/ino，物理 worktree identity 不同；alias 收敛到同物理根；独立 repo common identity 不同；真实 M14 ready 重取原登记不产生新树。 |
| G02a | actual Git worktree add 调用前 durable preparing+intent，路径尚不存在，metadata owner 已 held，M17 已接受真实 turn/claim 仍 queued。 |
| G02 | 真 Git add 成功而 workspace preparing/intent intended，M17 未 native；来自同 common-dir 的另一个 linked cwd 的 M16 prepare 排队。既有主树/另一 linked 普通任务真实 FixtureDriver turn 同时 active；独立 repo 真 M14 create 先完成。 |
| G03 | M14 持久回执完成后 M16 真 add 才执行；实际路径已存在但 schedule link preparing、occurrence.workspaceId=null 时仍持有；M17 仍未 native。M16 link ready+occurrence receipt 后才派发原 M17。 |
| G04a/b、G04 | M14 remove 与 M16 remove 已实际删除路径但 DB 仍 ready 时 M17 等待；实际 archive receipt 后才启动。M16 plan 第二 occurrence 复用同 link，不增加工作树；实际引用拒绝；dirty worktree Git exit 128 精确拒绝、不删除；清除该测试文件后实际 clean remove，分支不删除。 |
| G05 | 错误 expectedBranch 真实 preflight 未执行 mutating cmd，状态不变；另一 actual add 成功后刻意交付 -1，真实 workspace failed、intent needs_review、Git worktree 实际存在，候选标 unknown，原 create 重试拒绝未重复；同 repo 已接受 M17 queued、独立 repo M17 fixture 可运行。通过第二 SQLite 只读连接复核 unknown。 |
| G06 | 所有 Git 额外工作树只在夹具 teardown 中清理（不构成 unknown 生产清理授权），两主树原 HEAD 与 dirty.txt 内容/状态保持，SQLite integrity ok/FK 0、6 个离线 FixtureDriver 全关闭。 |

首轮 attempt-001 1/1；进一步增加作用前门闩和 no-effect 精确拒绝证据及清理前回执细断言，attempt-002/003 同源、独立数据库/临时根皆 1/1。没有意外红测；实际拒绝/成功后失回执的错误事实原样保留（command exit、stderr、SQLite 记录）。两最终轮语义判据及元数据各状态、源码哈希一致；随机路径/UUID/commit/time 不强制相等。既有组件回归在同一冻结私有源+R5 补丁默认装配下：6 个 GitWorkspaces 及 8 个 ScheduleWorkspaces，14/14、0 skip，其中含 offline npm 本地依赖安装；不是 MetaLane 生产接线全入口回归。

## 证据和重放
- `attempt-002/003/checks.json`、`commands.json`、`before-cleanup.sqlite-facts.json`、`stdout.txt`、`exit.txt`、`r7-git.cleanup.json`；实际 SQLite rows 和确认前后状态/真 Git 命令输出，原始 DB 仅私有现场。
- `attempt-003/gitwork.probe.test.ts` 完整可重放候选源码；原 R5 patch、冻结生产与文档哈希、私有源服务哈希、重跑命令和环境已保存。 `replay.sh <repo> candidate|regression` 仅建立私有目录并离线运行。证据清单 manifest.sha256.txt。
