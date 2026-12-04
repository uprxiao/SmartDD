# M17 R5 协调候选：条件式写入独占实验（开发前）

**冻结生产依据**：0fb65a2cd972a753c5fe87bb8611605684d72bf7；生产源码未修改。这是私有 candidate patch，未挂接生产 wiring。真实 bundled migrations / better-sqlite3 / AgentStore / DirectoryQueue / AgentTaskService / AgentRunService / DelegationService / ScheduleService，确定性离线 DriverInstance 与 drain/process identity fixture（不是 OS 真实进程验收）。Electron 42.11.14 仅作为 Node runtime，无窗口、账号、模型或网络动作。原 M14/M16 测试用例及断言未改。

| Attempt | 输入模式 | 实测结论 |
|---|---|---|
| 001 | 冻结原源码，按严格候选预期选 F01/F03/F04/F05 | 4 红、4 未选。普通任务确实跨 M14 已占 slot 开始；启动取消非委派 queued；resolveLaunch 失败无 Run 且原路径无候选 slot；旧 active/无 Run 被错误当作可派发。红是**候选预期**，并非全部是既有产品缺陷。 |
| 002 | strict candidate opt-in | 8/8 绿；实际 M14/M16 与普通写统一 FIFO、路径 alias、重启 queued、未知 active、精确无启动释放、post-fork 保留、按 owner 取消。 |
| 003 | strict patch + 默认旧模式，原定向回归 | 4 文件，86 通过 / 1 原有跳过；不证明 strict 兼容。 |
| 004 | strict patch + 仅原 M14 测试夹具 opt-in | E12/P1/G3 原断言 8/8 红，37 未选。原 P1 允许无关任务同根并发、正常轮末无交接保留 binding；G3 明确允许独立 turn 活动时准备 worktree。故**全局严格串行不可无声替代**。 |
| 005 | conditional 初稿 | 候选调度循环在反复阻塞时重新 schedule，微任务饥饿；30.24 s 后核对本私有 Vitest worker 的 PID/完整命令路径，仅 TERM 此 worker，退出 1；无完成用例、未执行其常规清理。保留差异及失败日志。不是产品缺陷。 |
| 006 | 修正 conditional，不再阻塞自激 schedule | C01/C02 两分支/C03 4 绿、8 未选。 |
| 007 | 最终 combined candidate + 全部 probe | 13/13 绿；含 C04 实际 SQLite close/reopen。 |
| 008 | 最终 combined patch，原 M14 测试夹具仅 opt-in conditional | 4 文件原定向回归 86 通过 / 1 原有跳过；P1/G3 正常保持。M16 测试其他独立夹具仍是原默认路径，当 M17 claim 存在时的实际 M16 行为由 C01/C03 专项覆盖。 |

## 条件式候选及状态边界
- 无显式 M17 claim：沿用原普通同根并发规则，同时记录每个已有共享写者（含 resolveLaunch 前未绑定 run 的 admit）于候选 SQLite ledger；不把老正常行为重分类为故障。
- 实验宿主 seam acceptCandidateWorkflow(taskId,key,text)：持久 claim key / text hash / 目录队列 / accepted turn 在同一同步 store transaction 中落实，再 kick；原 key 同内容重复同 receipt；异内容冲突拒绝。先前已排 M14 子任务仍 FIFO；有 claim 后新普通及真实 M16 写入不能越过它。多个旧 owner 各自精确 drain；只证明其中一个退出不能解除整个 fence。其他根可运行。
- C02 在旧普通 pre-run held resolveLaunch 时提交 M17；旧任务成功及启动前失败两分支均先阻塞 M17，旧任务已拥有的 admission 未被抢占。F04/F06 只允许本宿主 current-claim token、后续无 run/turn dispatch 事件且无绑定 Run/不确定 turn 证据时，以独立 directory.unstartedReleased 释放；不是伪造 drain。F07 process 事件后 open 失败仍持有确切 Run，直至独立 fixture drain。F05/C04 实际 SQLite 重开后的 active/unbound owner 缺证据时保持未知，不重派、不自动释放，原 queued 及 receipt 保留。
- C01 两个旧同根实际 offline driver overlap → M17 claim → 后续普通/M16 queued → 仅一个旧 owner drain 时仍 blocked → 全部 drain 后 workflow→普通→M16；C03 已排 M14 子任务→M17→真实 M16 且 M14 parent notification 正常。C04 重开仍保留旧 unknown/shared admission，workflow original queue/receipt，后来的同根写仍不可派发。

## 未证明、不可晋升
条件式策略需产品明确确认（不是当前 M17 正式授权方案）。实验 DDL 写在构造器、未做正式迁移/回滚、跨进程 owner epoch/启动 single-instance gate、旧宿主交接与进程死亡证明尚未接入；candidate opt-in 禁用 prewarm，性能/既有行为需验证。没有真实 WorkflowRun engine、真实模型/provider/原生进程群/GUI。只验证列明的路径与离线 drain 契约，不足以证明全部 real business/acquireBusiness、手工终端、直接宿主命令、Git preparation 等写者已纳入。Active goal 在 M17 claim 下全过程、跨根作业、同 task 后续 turn、真正多进程 crash、旧数据 migration 仍待验证。无 start 证据不足时保留（包括历史 unknown 的保守阻塞），不得按时间强行释放；未知修复/用户决策路径待设计。尾队列 fence 会持续至同根尾部交接结束，待验证实际饥饿/公平性。严格候选保留为对照，不推荐默认启用。

证据：各 attempt 原始日志、fixture checks、清理回执；只读合成 SQLite 查询导出及 hash。fixture 清理后的 DB 状态不能代替 checks 中中间状态。原始 DB 不入库。组 manifest 不包含私有依赖/临时路径。执行配方由归档回放脚本提供；attempt 目录记录实际配置、filter、原始 exit，非 shell 历史的逐字拷贝。
