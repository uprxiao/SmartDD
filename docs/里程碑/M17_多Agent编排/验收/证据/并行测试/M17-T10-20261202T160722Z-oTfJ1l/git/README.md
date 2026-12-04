# R8 Git 双向资源拥有者联合候选实验（续 R7）

## 严格依据和边界
- R7 已证明存在 metadata holder→M17 等待，但未证反向。冻结 HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7、R5 conditional patch、R7 最终源及正文输入 R0.3/T0.10/A0.9/round7 的 SHA 完整归档；生产源码仅在私有 archive 副本应用 R5 原补丁；没有改真实项目源、模型/账号或外部动作。
- 对照直接从 R7 attempt-003 抽取原样 MetaLane，真实 M17 actual active 时执行后来实际 GitWorkspaces.create，观察 worktree.ready/真实路径已出现而 M17 queue.active；逆向阻塞断言失败（attempt-red，实际 exit 1）。不把该红证据记作产品已存在功能的缺陷。
- 在原 R7 r7_meta / r7_workflow_meta_wait SQLite 表上增加 workflow FIFO 同序行和 meta_id，老表迁移保守 unknown；meta-lane-r8.ts 是最终可单独复用的测试本地适配器、meta-lane-candidate.diff 给出相对 R7 变更。与 R5 conditional 真实 AgentTaskService/AgentRunService/DelegationService/DirectoryQueue 接口组合，M17 claim 与 actual queue/turn acceptance 同事务写入；只有真实 released queue、同 task/turn/run、terminal stopped/failed 和 drain receipt 证据才释放元数据。**资源 release 不等于 WorkflowRun 业务成功**。实际单 host SQLite 连接 + fixture 驱动提供 drain 证明；未涉及真实模型/native/OS group。
- 真实 GitWorkspaces.create、内部 prepareWorktree、finalize、removeRegistered 和 ScheduleWorkspaces.prepare/cleanup + ScheduleStore.claim/begin/finish 被直接调用。Finalize 所需合法 delegation/attempt 行由测试 fixture 入库，随后真实服务产生真实 Git commit、intent、commit_provenance 和 attempt.commit_range；不是整个 M14 delegate 请求到通知的生产链。ScheduleWorkspaces 只替换私有 git transport 捕获和隔离门闩，调用原 runWorkspaceCommand，实际方法代码不变。GitWorkspaces 同样通过现有 command 注入观察真实 Git argv/result。无 JS 锁文件的联合场景；旧组件回归中有真实 offline npm 本地依赖。
- 候选 MetaLane 的 general effect 模式对非 Git 作用缺少可信 no-effect 证据时一律 unknown，允许调用者提供明确证据/身份/状态读回；本组主要验证 Git 模式，由并行综合组另行验证直接 Registry 等写入。Git no_effect 也只对受控制的入口和确定未作用/特定失败 + 磁盘核对有效，不靠磁盘值相等放行不明命令。元数据 operation key 重复拒绝隐式重放而不是实现完整幂等返回；workflow claim 重复返回真实原 receipt。
- **尚未证明**：生产 wiring、真实 App 多进程/多宿主互斥、崩溃自动处置、任意外部 Git/普通模型或终端写入、全合法入口/原生向外资源与身份替换、真实用户交互、永续公平、长期任务撤销/取消、反向物理已引用对象回收、多 turn/角色工作流及生产迁移。FIFO 是本有限候选验证；unknown 任一方向保留，未实现恢复后授权清除。D04 未选，不能宣称已解决完整 M17。

## 真实联合结果
最终 attempt-003/004 同源、独立私有 DB 与 Git fixture，2/2 Vitest ×2。一个跨组件联合测试分段 H01–H08，另一个真实 DB 旧候选迁移测试 H09。

| 判据 | 实际观察 |
|---|---|
| H01 | 主 repo/两 linked worktree/alias 的 common-dir identity 收敛，物理树 identity 独立。真实旧 M14 add 落地但准备 receipt 未到、旧普通物理 owner 仍持有，M17 W1 接受原真实 queue/turn 并按 common 串行；后续实际 M14 create/finalize/remove、M16 prepare/cleanup、第二 M17 按同一 FIFO 等待。重复 W1 同输入返回原 turn，改变输入拒绝。 |
| H02 | 旧 metadata 完成后 W1 取得 common exclusive，但其物理根仍被旧 ordinary undrained 阻塞；后来五服务无任何实际 disk/receipt 作用。与目标不同的同 repo 普通工作副本可真实 FixtureDriver 并行，独立 repo 实际 M14 create 完成；旧普通 exit 已收到而 drain=false 仍不释放 W1。 |
| H03 | W1 actual native dispatch active、之后 turn completed/模拟 exit 但 drain=false，五者仍无作用：later create workspace 未生、finalize HEAD 未动、remove path 仍在、M16 link 未生/old plan path 仍在；不能依据终态文本或 exit 单独放行。 |
| H04 | drain=true、实际物理 queue released 后显式核对 task/turn/run/drain 后释放 W1，后续 FIFO 的 M14 create 完成，再 M14 finalize。在真 Git commit 已出现但 intent/commit_provenance/attempt.commit_range 尚未写入时，后续 remove/prepare/cleanup 与 W2 仍队列；receipt 落地后才进行后项。 |
| H05 | 真 M14 remove 删除 path 但 DB ready、真 M16 prepare path 已生但 link preparing/occurrence 尚未绑定、真 M16 cleanup path 已删但 link ready，均各自保持 owner 至 durable archived/ready receipt；W2 最后派发。8 项 FIFO 完整完成，commit provenance actual 1、parent/attempt/range/HEAD 对上；M14/M16 remove 不删分支。 |
| H06 | expectedBranch 真实 preflight 拒绝，无 mutating cmd；重复完成 meta operation key 不隐式重做。另一真实 Workflow W3 terminal+exit 但 drain 无证，候选明确 unknown，后来实际 M14 尚未开始且排队；另一 repo 的 M14 真 worktree add 成功却故意丢返回(0→-1，原错误保留)，workspace.failed/intent.needs_review、原 create 拒绝重做；同 repo 的 M17 及后续 M14 都等待。第三独立 repo 完成实际 M17。 |
| H07 | 真关闭 SQLite/原服务并重开同一 DB 和新真实服务实例，旧 W unknown、旧 metadata unknown、后续等待事实与原 task/turn receipt 一致；重复请求仍原 turn、无新 native、禁止自动释放；第三 repo 实际 create 继续。 |
| H08 | 三个私有 repo 的所有额外工作树在测试 teardown 删除；原主树 HEAD/dirty.txt 内容及状态不变。旧 7 个 FixtureDriver 全关闭；重开 fixture/migration 清理，SQLite integrity=ok/FK 0。 |
| H09 | R7 旧 wait 表没有统一 FIFO 顺序，真实共用 SQLite 迁移后不虚构历史优先级，旧 claim 保守 unknown、重复仍原 actual receipt，同 repo later M14 无作用，0 native。 |

## 保留的红测和修正
- **attempt-red / R7 reverse 对照**：M17 active 同 common 后 later M14 create 真作用且 workspace.ready，逆向断言红，exit 1；没有篡改原 R7 MetaLane，实际状态/命令/SQL 证据。
- **attempt-001 / 候选第一版**：资源 release 谓词错误地只接受 stopped；真 fixture emit exit 0 后实际存储 capability_runs.state=failed,error_code=EXIT_0，实际 queue.released、对应 completed turn、drain 已核。拒绝合法安全释放导致后续等待超时/DB close 诊断。保留失败 source/stdout/failed-release-facts。最终仍要求完整真实 queue/turn/run/drain，允许真实 terminal stopped|failed，并记录 error code，资源释放不冒充业务成功。
- **attempt-002 / 候选第二版**：第二 Workflow turn completed 后无物理等待者，旧服务并不自动关闭原生会话，实际 queue 未释放；5s 超时。保留 source/stdout/failed-idle-receipt-facts；最终在真实 turn completed 后明确调用真实 AgentRunService.close，再核对受原服务控制的 drain/queue released，未降低判据。两失败现场均在明确私有 fixture 下另行物理 teardown 留回执，不算生产 unknown 恢复。
- 最终 attempt-003/004 exact same source, 2/2 ×2；同语义 FIFO/unknown 状态、meta-lane SHA、真实 provenance 数一致。随机 UUID/绝对路径/时间/inode/commit 不要求一致。原始 DB 仅私有现场，归档 raw SQL facts JSON。
- 定向原组件回归 14/14（M14 GitWorkspaces 6；M16 ScheduleWorkspaces 8，0 skip），R5 私有补丁下旧 default wiring，不是候选 MetaLane 全量正式接线回归或 E07/E01 验收。

## 证据入口与重放
attempt-red、attempt-001/002 完整对照与迭代失败；attempt-003/004 完整最终 test source、SQLite rows、真实 Git argv/stdout/stderr、checks、exit、fixture cleanup。meta-lane-r8.ts final 单独源码；repeatability.json、manifest.sha256.txt。replay.sh <repo> candidate|red-r7|regression 创建隔离副本重放；red-r7 预期 exit=1。只有生产授权后才可选择策略、接线及正式验收。
