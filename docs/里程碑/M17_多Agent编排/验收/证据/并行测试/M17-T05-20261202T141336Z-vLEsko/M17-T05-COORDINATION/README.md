# M17-T05-COORDINATION：真实既有宿主组件与候选统一资源准入

基线：HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`、feature/0.1.8；私有 Git archive + APFS clone 的依赖，Electron-as-Node 42.11.14 / Vitest 4.1.11。所有项目/工作区/数据库/配置均为独立合成夹具，不读取 / 写入日常数据。既有 AgentTaskService、AgentRunService、AgentStore、DirectoryQueue、DelegationService、ScheduleService 与真实磁盘 SQLite 使用生产源码；确定性 offline DriverInstance 仅提供进程标识、开始/完成/中断/退出脚本化事件，drained 由夹具明确给出；不是实际模型、真实 OS 子进程或生产 WorkflowRuntime。

## 结果

- 最终两次独立执行（attempt-003/004），各 5 个 Vitest 通过、7 项不同技术观察一致（fresh UUID 差异剔除）；其中 3 个是风险边界实证、4 个是窄适配器可行性观察。不得把风险复现作为生产缺陷已修复或正式业务通过。重复执行不重复计数。
- **E01-R3-01（既有边界）**：旧 M14 子任务 active 期间，普通宿主输入即使手工加入同根 queued row，旧 beforeDispatch/admitWrite 会取消该行并允许普通任务派发，原子任务仍 active。旧准入由委派身份决定，不是全宿主 writer gate。没有修改真实工作区内容或运行任何命令，观察的是派发状态。
- **E01-R3-02a（候选）**：通过公开 attachCoordination 组合旧服务，在 beforeDispatch 前为顶层写入任务使用同一个 DirectoryQueue 获取资格；委派 M14 子任务继续使用既有路径；同根/真实 symlink alias 同一身份，接受顺序 M14 child→workflow-like 主机输入→待取消输入→M16 实际定时发生记录；不同根并行。相同委派请求、相同宿主输入重复返回同收据；M16 已 accepted 并标 running 时原生 turn 仍 accepted，没有派发，说明必须区分接受与实际执行。
- **E03-R3-02b（候选）**：等待中的任务被取消而不派发；旧父进程发出结束及退出事件，但 drain evidence=false，当前 active 资格仍保留，同根等待任务不派发；不同根继续。
- **E08-R3-02c（候选）**：drain evidence=true 后按 M14 child→workflow-like→M16→M14 结果通知 FIFO 实际派发；M16 实际 ScheduleService 将其发生记录归为 completed，M14 父任务收到真实宿主通知 sourceKind=notification；取消任务未启动。
- **E03-R3-03（既有边界）**：磁盘中的非 M14 queued row 在 DB 重开后仍 queued；旧 DelegationService 构造时清理会将其置 canceled。单纯 attach 包装无法在重启时恢复它。
- **E01-R3-04（候选边界）**：最小包装在 resolveLaunch 前获准，但启动参数解析明确拒绝，turn failed、无 run，slot active/run_id=null，同根后继继续等待。需要以事务链接 admission/attempt/run，或在证明未启动时回滚；未知必须保留，不能按时间自动释放。
- **E03-R3-05（候选）**：AgentTaskService.stop 精确当前 owner run，离线驱动确认仅目标一次中断，其他根 0 次；owner turn interrupted，仍等 exit+drain；明确 drain 后 slot released，后继派发。

## 实施前的必要约束

1. 把 writer admission 从 DelegationService 的 usesWriteQueue/admitWrite 身份判定抽取为统一宿主资源合同（原生工作、M14、M16、M17）。真实根与重叠范围明确；M14 worktree 策略、只读可信证明、项目和业务接口再独立验收。
2. 记录持久 owner kind/attempt/run/实际 host epoch；启动恢复不能将所有非 M14 queued row 一概取消，也不能仅凭 active row 的时间推断结束。旧 M14 的结果通知、排空、延期取消语义须保留。
3. 启动前 slot 与派发/启动事务要有明确定义；未创建 run 的 pre-run 失败须证明未启动并回滚，或转为待核实资源占用。既有 TaskCoordination 仅 beforeDispatch/opened/settleClosedRun，未覆盖 resolveLaunch 失败前的新获准 slot。补充生命周期和恢复，不要在适配器内直接强行解除。
4. 真正的模型、多宿主进程、实际 OS 进程出生身份与排空（另组已有），真实只读强制、全局并发数限制（现有 maxChildren 只计 M14 子任务）、生产预热/业务执行绕过合同验收均未验证；此包装不是可发布方案，不修改 src 或阶段产品规则；正式实现需要继续评审授权。

## 核验与留档

attempt-001 为私有快照遗漏 tsconfig.web.json 的 0-test 夹具错误，保留失败原件；从 HEAD 补全后 attempt-002 4 tests/6 observations；扩展主动取消判据后 attempt-003/004 独立重复。每个 attempt 含 source/config/command/freeze/日志/checks/result/cleanup/manifest 与 SQLite 实际行摘要（原始合成 DB 已检查 integrity 和 foreign_key，按内容 hash 记录到摘要、原件留在私有诊断目录，不作为生产数据提交）。

复跑：同一兼容的 macOS/arm64 依赖环境，运行 `bash replay.sh <SmartDD 仓库绝对路径>`。脚本生成新的私有根，Git HEAD 和依赖独立拷贝，不改给定仓库。也可参照 attempt-004/command.txt 手动复跑。所有工作使用固定夹具，不接模型/凭据/网络/日常 UI。

本组只提供技术判据，完整 A05/A08/A15/A23/A26 等正式业务验收 = 未执行。
