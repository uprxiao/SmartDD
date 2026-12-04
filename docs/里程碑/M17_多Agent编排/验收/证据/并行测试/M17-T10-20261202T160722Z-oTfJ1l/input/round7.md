# M17 第七轮前置实验与结果（2026-12-02—03）

**依据：** 冻结 R0.3 / T0.9 / A0.8；分支 `feature/0.1.8`，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`。延续 R6 的 W03/W04 反例及 R5 未选择的 conditional 候选。三组独立私有隔离，未改生产或原型、未使用日常数据、未新增真实模型消耗。参见 [轮次记录](../验收/并行测试/轮次/M17-T09-20261202T155746Z-tn7sFu/轮次记录.json)、[冻结输入](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/input/SHA256.txt)、[总清单](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/manifest.json)。下文为技术判据与反证，不是正式用例通过。

## 1. 合法手动终端（W03，E01/E03/E08）

原 R5 未适配的实际 task terminal 重新红测：私有本机 shell 仍存活，M17 候选却进入 active。私有候选为 task/home/manual shell 使用独立 terminal owner，而非伪造 Agent task；在实际 native spawn 之前登记 preparing，绑定终端 key、实际 PTY ID、目录实体、出生身份、退出与组收口分别记录。最终两轮同源各 6/6（其中 T04 判定缺项），原相关组件回归 5/5。

| 判据 | 实际结果 / 边界 |
|---|---|
| T01 | 实际 task 与命名 home openAt 两个真实 PTY（包括根 aliases）在 native spawn 前已有 owner。等待的 M17 和后续同根普通 turn 均 queued；拒绝新同根 named shell，异根正常；不自动结束旧 shell。第一 shell 显式关闭后仍待第二；第二实际 exit 后注入 group unknown 继续持有，恢复真实 exact group stopped 后转交，M17 不被晚到 turn 越过。仅受控 group-only 夹具。 |
| T02 | 旧 generation 已释放后同 key 重开获新的 PTY/owner；旧 expectedPtyId 的 close 拒绝、重复旧退出不改变新 owner。现行生产 IPC 仍 key-only，未迁移。 |
| T03 | 未登记根在作用前拒绝；拟启动抛错而无可信 no-fork receipt 仍 unknown，数据库模拟重开保留，不自动重开/释放。 |
| T04 | **缺项**：一般 interactive shell 实际退出、现有 helper 证实 exact process group stopped，但不能证明整个 session/所有后代，保守候选继续 unknown。没有启动跨组/脱离进程，不把 fixtureGroupOnly 当一般用户 shell 的可配声明。 |
| T05 | 无 W claim 时，同根两个真实普通 shell、两个独立普通 Agent turn 并存，保持既有并行语义；Agent 为离线 Driver，不执行并发真实写。 |
| T06 | 真 fork 已发生但候选初始身份收据不可用；旧 owner 不被自动杀或释放，即使独立观察者后来确认退出，仍不能把后见 PID 当初始绑定证明。 |

[完整事实、红绿、复验、清理](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/terminal/README.md)。本机现有 helper 以 pgrp 建立准确 birth/组证据，不涵盖一般终端 Session 及多平台排空；需要可核验的真实退出契约及产品策略。不能仅凭关闭 UI、map delete 或一次 group-stopped 释放。现存合法人工 shell 提示/等候或用户申请明确隔离；不静默强杀，也不擅自关闭普通终端功能。实际 home/注册、其他一般 PTY、生产 controller/IPC 和旧实例迁移仍未接线。

## 2. 共享 Git 元数据、M14/M16 工作树（W04，E01/E03/E08/E11）

复用真实 GitWorkspaces.create/removeRegistered、ScheduleStore/Workspaces.prepare/cleanup、真实 SQLite 和两真实私有 repo。测试本地 MetaLane 以 `git-common-dir` 的 canonical + dev/ino 标识共享元数据，再用既有 directoryIdentity 标识工作副本；候选在 API 之前登记持有，真实命令及实际 workspace/intent/occurrence/archived receipt 完成后才释放。同源最终两轮各 1 个联合测试、9 个分段（G01/G02a/G02/G03/G04a/G04b/G04/G05/G06）通过。原 M14＋M16 工作区测试 14/14，含真实 offline npm 依赖。

| 判据 | 实际结果 / 边界 |
|---|---|
| G01 | 同 repo 主树及两个 linked worktree 的 common-dir dev/ino 相同，物理工作树不同；alias 收敛，独立 repo 不同；ready 重放不产生新树。 |
| G02a/G02 | 真实 worktree add 前 preparing/intent 已持久、path 未出现、meta owner held；已物理创建但回执未到时 M17 仍 queued；同 common-dir 的 M16 prepare 等待；独立 repo 的操作与不同工作副本普通 turn 可继续。 |
| G03 | M14 回执完成后 M16 真 add；path 已存在但 link preparing/occurrence 未绑定仍持有，M17 等待实际 ready+occurrence receipt。 |
| G04a/b/G04 | M14、M16 physical remove 后 DB 仍 ready，直到 archive receipt 才允许 M17。第二 occurrence 复用、真实引用拒绝，真实 dirty remove exit128 保留内容与 refs，clean remove 保留分支。 |
| G05 | 错误 expectedBranch 未执行 mutating cmd；真实 add 成功后人为丢失返回（0→-1），实际 workspace failed/intent needs_review，真正 worktree 仍存在，owner unknown，拒绝原 create 重复，第二 SQLite 只读连接复核，独立 repo 可运行。不能以状态相等代替未作用证明。 |
| G06 | 夹具 teardown 清理，原两主树 HEAD/dirty 不变，FK 0、integrity ok、6 个离线 driver 关闭。未知清理仅实验资源，不是正式产品策略。 |

[原始命令、SQLite、重放及边界](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/git/README.md)。这证明现有真实服务 API 的候选联合流程；测试本地 adapter、单 host/连接、确定性 Worker/排空，不是全链部署。只证明已有 metadata 作用→M17 等待和同 common-dir 受控 metadata 串行，并未证明 M17 active 后所有其他入口反向准入、完整 M14/M16 调度链、持续公平性、生产 finalize/recoverIntents、外部 Git 操作、资源身份替换以及真实崩溃恢复。需下一步统一双向资源合同与 owner 证据。

## 3. 后台预热与启动投射（E01/E03/E05/E08）

R5 conditional 私有候选全局禁预热，仍在 finishSwitch 调用 resolveLaunch；原 M14 普通切换行为本应保留。由实际 AgentTaskService/AgentRunService/DelegationService/DirectoryQueue、真实 SQLite、真实 Git 和实际 SkillProjectionService 做私有候选验证。首次同源 5 条新判据红；最终同一个 8 用例探针在 R5 base 为 7 红/1 绿（绿是 L08 缺项反证），R7 private patch 后两独立轮次 8/8（7 正向、1 缺项），无 production diff。附加原 switching 24 条断言（只调整独立目录和挂载真实候选协调器、原预期不变）与 Skill projection 12 条原用例共 36/36 通过；不冒称其他入口及候选组合全量回归。

候选：后台预热为非排队的 speculative operation，在 resolveLaunch 之前先登记；有 M17 pending/active 时跳过同根预热，不为选择切换新增 FIFO claim，异根/无竞争保留 resume。获得资格后直到 resolver/integrate/open 的确切返回，不能因未看到 native run/turn 或取消而提前释放；有 native run 绑定后按旧精确排空协议；正常前台接续复用 warm session。私有协调补丁非生产选择；真实模型/原生 ProcessGroup 排空为夹具。

| 判据 | 实际结果 |
|---|---|
| L01 | 无 M17 保留 Codex native thread 的离线 protocol session 恢复、run owner 绑定，无自动输入；前台只发一轮到同一 session。 |
| L02 | 已有 M17 同根工作流 active 时不调用新后台 resolver、不生成 speculative queue/owner；独立根仍预热。 |
| L03 | pre-run resolver 门闩期间实际持久未绑 run owner held，W queued；回执到后发现竞争跳过预热、精确无原生启动释放并交接。 |
| L04 | 实际 SkillProjectionService.prepare 修改私有 repo 的 `.git/info/exclude`、保持原用户行与源文件；投射真实效果发生但 callback 未返回时 owner 已绑定 run，W queued，未 close。回调返回且 run stopped 但注入排空未知仍不释放，恢复夹具排空证明后 W active。 |
| L05 | resolver 在原生启动前明确失败，精确新 owner 无 run 而 released；新前台操作仅发一次。 |
| L06/L07 | 分别在 resolver in-flight 和实际 Skill 投射后未返回时提交 stop，保持原 owner，W 仍等待，未提前 close；返回且相应已证明排空后再交接，不发 speculative turn。 |
| L08 | **缺项**：独立合法 registry revoke 调用实际服务可删除已投射链接对应的真实共享 Git exclude block，W fixture active 时不进入当前启动阶段的 owner。未与实际 Worker 写入重叠，源及无关行保持。生产 index 已将 registry.revoke/afterScan 接至 SkillProjectionService.revoke/reconcileSources；须纳入独立管理动作生命周期或冻结投射，无需把用户的正常配置改动当恶意行为。 |

保留首次 001 的失败，002 候选及夹具校准（让排空未知只作用于新投射 run、独立根确认新的 prewarm），003 增强 close 和 stop 断言，004 专项回归，005/007 同源最终重复，006 用完全相同最终测试重现 R5 不满足新合同。证据 [R5 同源反证](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/launch/attempt-006/vitest.txt)、[005](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/launch/attempt-005/checks.json)、[007](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/launch/attempt-007/checks.json)、[回归](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/launch/attempt-004/vitest.txt)、[候选 patch](../验收/证据/并行测试/M17-T09-20261202T155746Z-tn7sFu/launch/r7-launch-candidate.patch)。

源核对：现有 materializeAgentPlan 的目标校验限定到 WillYou 私有目录；不能将该路径未经区分说成真实项目写入。试验的 resolver 与 integrate 由夹具提供，比生产 wiring 更窄，实际 shared mutation 是现有真实 SkillProjectionService 作用。现有项目/用户 Skill 管理、撤销/自动清理、所有跨工作树共享 Git metadata 及实际 app shutdown/多进程/多平台原生 owner 尚需共同合同；独立三组私有候选未合并成一份生产候选，不能相加当一套已完成全入口实现。

## 4. 收口

本轮复验明确 R6 两反例有候选可行路径，真正新增了多组合法资源生命周期证据。7 个启动正向判据、终端 5 个正向/保守判据、Git 9 个联合分段，2 个明确缺项 T04/L08；另 55 个回归断言（5＋14＋36），不同层级不得重复计为正式用例。E06 禅道为后置。正式 M17 仍 0 通过。

尚未闭合优先项：统一工作副本/共享 Git metadata/终端身份与双向准入；通用 shell/实际原生 actor 的可证明排空与未知处理；registry 自治管理动作/撤销与冻结包，D04 的兼容和清理落地策略；完整 M14/M16 生产接线、迁移、全 App 回归；D05 追加受限模型认证/AGY 终态、严格模型身份、真实单/多 Ticket 同版本评审与实际权限；P0.4 评审和正式开发授权。现行需求 R0.3 不改，更新 T0.10/A0.9 候选，既有 M14 普通并行产品契约继续保留。
