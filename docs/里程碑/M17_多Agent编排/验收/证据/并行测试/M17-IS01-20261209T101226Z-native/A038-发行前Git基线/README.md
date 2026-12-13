# M17-A027/A038/A041 · 软件工作树现行接线及 A038 领取与发行之间的本机复验

当前代码 `feature/0.1.8` / `8acea80a7f27a85499dd20c9b18f88c815c0c067`。唯一原合同见阶段 `验收/测试用例.md` 76、92、95 行。三条原状态为 A027 阻塞、A038 部分、A041 阻塞。新测试补 A038 本机 I 的一个子场景，本轮足迹为 1/1 测试、0 整例通过。

## A038 新证据

共享用例 `src/main/core/bots/plan-service.test.ts:1639` 和 DEV106 已有实际合成 Git/前置成果经过独审/旧基线等待/隔离注册证明，但工作树登记由夹具手写，故障主要从单一 `guard.admission` 与 `resource.verifyCurrent` 观察。本轮使用生产 `GitWorkspaces.create` 创建并保存前后票两个 Git worktree 和已完成 `worktree_add` 意图，再进入生产资格领取和实际发行前 SQLite 事务。

1. 原前票的实际合成 Git 提交及通过的受控独审确立来源。后票在主分支还指向旧 SHA 时保持同一 prepared 意图，0 新任务、0 后票派发事件。独立私有 Git 仓库真正 FF 到审查过的确切 SHA，原后票派发出的基线和实际 worktree 的登记基线、初始 HEAD 精确相同。保留现行原输入引用和两套工作树收据。
2. 同一后票在生产 `BotAdmissionService.tryClaim` 取得资格且预算只为 reserved 后，使用可恢复的 detach 真正把后票物理 HEAD 置于旧提交。原分支引用继续指当前受审 SHA，目录 device/inode 和登记不变，工作树无未提交文件。实际 Git 检查命中“前置 Git 产物尚未实际集成到本次准确基线”，生产 `beforeNativeIssue` 拒绝。资格物理行未改、预算仍 reserved（`issued_at IS NULL`）、0 `native-turn-issue-authorized`、原 turn 仍 accepted 且无 Run/nativeTurn/start。
3. 切回同一个原登记分支和现行 SHA 后，生产原资格在同一受控 run 上只写入一次授权事件，原预算变 issued。重复调用因原预算已无未发行预留而拒，未重复写事件；实际 Turn 没有 dispatch/start，也没有真实子工具。两个场景的上游工作树、主项目 Git 状态/HEAD 和原 inputs 保持。
4. 正向只证明生产宿主事务内的允许记录，同行的模型、原生 ACL、原生执行/作者回执仍是明确未发的受控本机值。只运行私有 Git 命令，禁本地 Git 传输、关闭 hooks 和任何依赖安装；未启动 CLI 模型、GUI、打包，也未更改公共工作区。前两次私有夹具查询列名及重复请求预期的失败原样保存。

## 现行生产接线与最低未证边界

| 原例 | 当前真实生产复用点 | 要形成仍缺的实际原证 |
| --- | --- | --- |
| A027 | `GitWorkspaces.create` 登记普通仓库/分支/基线、写实际工作树意图。正常 `finalize` 对带脏文件的受管 Work 明确拒宿主自动提交；workspace 创建成功只证明物理载体。 `M14GitArtifactAuthority.verifyGit` 核当前实际受管作者、干净登记工作副本、实际当前提交；`M14GitInputAuthority.verifyCandidate` 核冻结 scope、真实谱系和完整路径差异，是提交后判据。 `NativeDocumentWorkRuntime.supportedPlan` 的实际门仅容宿主私有文档及提交项目材料的准读，拒普通项目写/实现/集成。 | 独立明确原用户确认与原项目物理根、分支/基线、冻结实际允许的写及测试范围；从原已受理计划到工作树真实目录身份和受管 actor/绑定/generation/待发 Turn 的同一证据；可信原生适配以真实生效的工具及 OS 权限约束直接作者写入/自测/commit，两种原合同的实际执行器各自得到红或前置缺项、实际测试退出及真实提交，原主机只登记与核证。 |
| A038 | `BotAttemptService.beginDispatch` 在原派发事务记录确切 `gitBase`（`M14GitInputAuthority.dispatch`）；生产 `DelegationService` 告知 GitWorkspaces 期望 root/branch/base；`M14BotResourceAuthority` 调 `M14GitInputAuthority.admission`，`BotAdmissionService.beforeNativeIssue` 再核当前资源/预算/Work 并写授权。本次证实最后一步再次观察物理版本。 | 原正式 T1 作者产物和实际独审、实际集成、T2 真实宿主受权后启动与工具读取、旧前置成果拒绝均须同一实际 Work 的原 provenance。现有两层准入门可复用，真实软件角色/runner 的前提仍缺。 |
| A041 | `BotProjectSnapshotInputs.capture` 核登记物理根及明确已提交对象/普通文件范围，可给现行文档主机用 `projectReads` 保存、读取不可变正文。 `M14EvidenceAuthority.commandObservation` 可核原受管命令标记、任务/运行/行、原始固定摘要；`software-test-observation.ts` 只有纯评估器，无生产调用者或可信独立 runner/reporter。D22 只在合成同 SHA 的独立系统实验证明 macOS 保护目标写拒绝、私有 scratch 可写及命令正常退出。 | 从原正式候选提交及当前独立 B 的授权生成标识清晰的只读 archive、只读域与独立唯一 scratch，现行批准 runner/reporter 实际在当前 SHA 上运行冻结测试和写拒/写许探针。验真实命令/版本、角色/启动/终态和完整报告，把前后原 checkout 的 Git 和文件证据关联同一个 B。实际 OS 保护或终态不可核则该准入保持阻塞。 |

`BotProjectTextWriteApprovals.registerAccepted` 只可在 `BotLaunchService.acceptWork` 同一交易登记；交易建立 Run/冻结快照后调用 `authority.accept`，随后终结原 launch、写原唯一 `launch-accepted`。写授权服务要求 prepared 与冻结的 authorization/enforced-access 均包含同一独立正面证据，且原确认、成员、计划、Git 物理根和所有路径完全一致，接受时重捕提交/文件字节。现行主进程只构造授权服务，由候选 proof 分类器读取；生产没有调用 `registerAccepted`，也没有实例化 `BotProjectTextCandidateLedger` 或登记作者可调用的宿主代写入口。该授权限宿主文本候选本身，不能授予原生 author 的 scope。候选 Git checkout 的原意图、物理/完成回执与 provenance 用于只读分类，`M14GitArtifactAuthority` 明确拒将它当原作者提交。DEV117 原组成红和 DEV118 修复正是候选/执行目录身份分离，均没有提供上述原生软件作者权限或真实软件自测签发。

两源码审查起点为阶段证据 `M17-M18_DEV117_20261209/m17-project-text-review/REPORT.md`、`M17-M18_DEV118_20261209/README.md` 和原 A041 已归档的 `并行测试/M17-E02-20261209T095114Z-a011/A041-系统实验/summary.json`。
