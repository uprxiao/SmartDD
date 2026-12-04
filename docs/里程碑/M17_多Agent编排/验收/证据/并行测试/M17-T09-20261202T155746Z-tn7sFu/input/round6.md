# M17 第六轮前置实验与结果（2026-12-02）

**依据：** R0.3 / T0.8 / A0.7，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，分支 `feature/0.1.8`。本轮沿用第五轮未选定的 conditional 私有候选，不改变 M14 的产品规则，不改生产源码，不调用额外模型。轮次 [登记](../验收/并行测试/轮次/M17-T08-20261202T154745Z-aZbpoK/轮次记录.json)、[总证据清单](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/manifest.json)、[冻结输入](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/input/SHA256.txt)。全部正式业务验收仍未执行。

## 1. 原生权限和命令凭据（E01/E04/E05/E10）

在私有 HOME、受控临时目录调用实际安装的 Codex app-server，保存生成的三份协议 schema 与原始 RPC。本轮未发模型输入。最终同源独立两次均 8/8：

| 判据 | 实测 |
|---|---|
| P01–P02 | 宿主写入正对照成功；实际 command/exec schema 有 sandboxPolicy，thread/shellCommand 不提供相同显式策略；实际新建空会话的 native readOnly / never 回执。不能用用户 shell endpoint 替代 Worker 权限证据。 |
| P03–P04 | 真正 native readOnly 可读、对两处私有夹具写入均 errno=1；workspaceWrite 只允许所属项目夹具，邻接夹具写入被拒绝，原 canary 不变。两类命令均显式禁网络；不是模型产生的调用，也不是 AgentRuntime 真实接线。 |
| P05–P06 | 同时传 permissionProfile 和 sandboxPolicy 原生拒绝（-32600）；普通固定命令真实退出码 7，而非 Agent 文本。 |
| P07–P08 | 真实命令退出 0 而 stdout 上限仅 32 字节，必要尾部判据缺失；宿主必须拒绝不完整证据。250 ms 超时返回 124、无完成标记。 |

第一次 attempt-001 4/8：实验外层 sandbox 与实际 native sandbox 嵌套失败（exit 71）；P08 首轮仅观测未完成，不能验证超时语义。后续仅去除**本实验额外的外层**，使用私有配置、禁模型请求、封闭 loopback 代理，明确由每条 native command 的 sandboxPolicy 强制资源限制；真实 002/003 超时与写入域判据再实测。旧通用 Probe 的 cleanup 中 policy 字段为其默认模板字符串，002/003 实际没有外层 sandbox；以确切归档脚本、RPC、结果 scope 为准，不能称外层 OS 网络隔离已通过。真实原生只证明本机执行器对应直接 API，不能推出用户/模型许可流程、其他执行器或跨平台等价。

证据：[首次](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/permission-attempt-001/result.json)、[复验 002](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/permission-attempt-002/result.json)、[同源重跑 003](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/permission-attempt-003/result.json)、[实验脚本](实验/e05-codex-native-command-policy.py)。

## 2. 跨域联合候选（E01/E02/E03/E04/E07/E09/E11）

以真实旧数据库迁移器、实际 AgentStore/AgentTaskService/AgentRunService/DelegationService/DirectoryQueue，复用 R5 配置域及未选择的协调补丁，加私有适配器。实际 Git、真实 Python 命令和持久 SQLite；Worker/排空事件为确定性夹具，不是原生模型或真实进程退出。首版通过但凭据对象直接传入且未断言完整回滚；最终 002/003 同源两次各 1 个联合用例，6 个判据均成立：

| 判据 | 实测 |
|---|---|
| X01 | 确认/计划/绑定重复同收据、异参数拒绝、非法图拒绝；实时 member 变更令预检签名变化，旧 Run 仍引用冻结 Profile/model。 |
| X02 | 旧 ordinary 持有 A 根，B 先派发；旧退出但 drain 未证实前 A 不派发；模拟 drain 后 A/B 实际宿主记录存在重叠。 |
| X02R | C 缺失前置版本，真实 git ancestry exit 1；已有 task 创建及 claim 的事务回滚。tasks/agent_tasks/turns/claims/queue/runs 数量逐一同前（4/3/3/2/2/3），driver 不增；正确前置进入后才派发。 |
| X03 | A+B 版本真实命令 red exit 1，A+B+C green exit 0；两个持久 command receipt 绑定 Git SHA、输入摘要、实际 task/turn/run 与 stdout/stderr hash。候选 Gate 读取持久 receipt，拒绝旧 commit、无收据和篡改 turn 摘要，重复取原结果。 |
| X04 | 实际 DB/服务重开，保留未绑定 native run 的 unknown owner、精确 claim/Run/plan/task/turn/queue 收据，同根普通/Workflow 待资源，独立根继续，未重复派发。未知人为设置；不是 OS 崩溃实验。 |
| X05 | 五个独立 Git worktree 清理；主树 HEAD/dirty 不变，SQLite integrity_check=ok、FK=0，两轮最终 Green stdout 摘要一致。 |

[联合实验详细记录](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/integrated/README.md)、[可重复性](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/integrated/repeatability.json)。真实 Git 动作由私有宿主 CLI 控制，Gate 生产者为私有适配器，不是现有 GitWorkspaces 的完整生产协议、通用可信 Evidence 生产服务或正式 E07 App 集成；不证明模型身份或用户审批、真实排空与生产崩溃恢复。

## 3. 合法写入路径与回归（E01/E03/E08/E11）

基于相同冻结源和 R5 conditional 候选，验证现有服务实际路径和正常行为，不把所有入口等同 Agent turn。

| 判据 | 实测与结论 |
|---|---|
| W01 | 同一任务两个真实 acquireBusiness 租约；首次/重复释放仍 held，等待 M17 时后续同根业务排队，异根可进入；最终释放按 FIFO 交接。候选通过。 |
| W02 | 已获资格而无 run 的业务 owner 重开数据库仍 held，M17 等待，异根正常。候选保守恢复通过。 |
| W03 | 真实手动 PTY 完成私有目录内无害标记后持续存活，未进入候选租约账本，M17 可进入 active。**未通过全写入准入要求**。未并发写入、未声称文件被破坏；已存在合法 shell 的生命周期需处理。 |
| W04 | 真实 GitWorkspaces.create 的 worktree add 已落地、preparing 回执前人为门闩；同一候选 W 可 active，准备操作无 owner。**未通过全写入准入要求**。仅直接服务层，完整 M14 调度链/真实并发 Git 故障未验证。 |

四项断言 4/4 中有两项是反证，不是四项业务通过。旧六组组件测试第一次 55/56（隔离 PATH 缺 npm），只校正 PATH 且保持 offline 同源原用例复跑 56/56、0 跳过。含宿主业务请求、手动终端、Git 工作树、切换、真实 owned-command 进程组/后代排空与 PTY；预热/切换旧测试仍默认装配，不能推导启用协调器后体验保持。经实际入口审计，还需纳入首页/通用 PTY、Git common-dir 共享元数据、M16 prepare/cleanup、工作区 finalize/恢复、launch 投射及预热、宿主每个 write handler 的所有者及回执。不是承诺控制用户或其他应用的任意外部进程。

[结果](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/writer/README.md)、[入口图谱](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/writer/entrypoints.md)、[清理](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/writer/cleanup.json)。

**建议合同（尚未选择）：** 受宿主控制的写资源需具备工作副本身份及共享 Git 元数据身份，取得/保持/安全释放的证据覆盖实际作用前、进行中、已作用但回执未到、回收和重启。不能用路径不同或命令回执单独推出共享 Git 元数据已空闲。对现存用户手动终端先提示/等待或明确隔离，不静默强杀；该体验、预热和普通并行兼容策略应由 D04 确认。必要时继续在私有候选验证生命周期，正式接线及全量回归只在正式开发授权之后进行。

## 4. 真实模型研发的执行前准备（E07）

建立 [E07 bounded harness](实验/e07-live-research-harness.py)，默认不读隔离测试凭据、不发模型输入。准备同一需求下一个 Ticket 或三个（A/B 独立、C 依赖 A+B），实际宿主 Git 工作树、真实 unittest、冻结目标/必需测试、独立 Reviewer 输入。首次准备因 Git porcelain 前导空格被错误剥离，单/多 gate 均不通过；保留原输入/结果。修正 NUL 分隔与两列状态解析，不修改测试预期；002/003 两次真实本地 Git/红绿 unittest、三条/四条必要用例、用户样例树与测试文件保护均通过，Worker 和 Review 输出明确为确定性夹具。两次 model-operations 均为空。无授权的 live 启动在创建执行目录和输入前被拒；额外模型回合明确需要授权。实际模型脚本路径仍未实跑，不声称首个真实请求一定成功；声明成本上限仍不等实际硬账单封顶。

| 方案 | 计划所需原生用户回合 | 状态 |
|---|---:|---|
| 单 Ticket + 独立审阅 | 2 | 离线准备通过，真实回合未执行 |
| A/B/C + 独立审阅 | 4 | 离线准备通过，真实回合未执行 |
| 两者 | 6 | 待明确追加预算；额外 AGY终态回合另计 |

[原失败](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/e07-prep-attempt-001/result.json)、[修正后](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/e07-prep-attempt-002/result.json)、[同源复跑](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/e07-prep-attempt-003/result.json)、[授权守卫](../验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/e07-guard-refused.stdout.txt)。两种不同客户端/路由与独立 session 不能自动证明严格物理模型身份。

## 5. 收口与尚未验证

本轮 8 个 native 判据、6 个联合候选判据、4 个写入口观察（2 正向、2 缺项）、56 个原组件回归及 2 个离线准备场景（独立重复不计新项）。**这些都不计正式 A 用例通过**。E06 禅道按 R16 后置，非首期缺陷。

| 尚未闭合项 | 后续进入条件 |
|---|---|
| M17 全合法写入口/owner、启动投射/预热、Git 元数据、定时准备及回收 | D04 不改变 M14 既有并行的候选仍须解决 W03/W04 等；先验证精确资源身份和生命周期，避免扩大成未经确认的全局串行；正式全入口实现和回归需开发授权 |
| 真实账号、权限与模型、官方 Skill 版本、AGY 终态、可证明跨模型身份 | 真实隔离测试账号/追加回合授权，明确何种 provider 权威证据可接受；严格身份不明时仍阻塞。原 AGY unknown 不自动重发。 |
| 真实单/多 Ticket 研发、独立模型评审、Gate、与原生 UI 权限审批结合 | D05 测试项目/权限/预算确认；本轮 fixture 准备和真实命令不代替模型或正式 App |
| 正式领域、IPC、迁移、恢复、清理、UI、真实 App 全用例及平台 | P0.4 和 D04/D05 用户评审，明确正式开发授权后，按最终合同实施及验收；不宣称当前正式通过。 |

未改 R0.3，只更新 T0.9、A0.8 候选与过程记录。按真实观察继续补齐，不因已获得明显技术路径而声称所有验证完成。
