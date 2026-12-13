# M17 软件 Work 原生作者生产接线核对

目标是 A058 原三票 / A062 原线程的实际软件工作。当前分支 feature/0.1.8，Git HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067，加已有已暂存实现。本次只读取源代码、原证据和本机锁定的二进制。

## 生产门

| 门 | 当前事实 | 准确接线 |
| --- | --- | --- |
| 原 Work 和计划 | index.ts:326 仅装 NativeDocumentWorkRuntime。native-document-work.ts:66–69 仅认 Claude 资格。:111–136 拒实现、集成、原生工作树和没有冻结文档判据的测试。:383–392 拒 nativeGitPreparation。 | 保留现行文档路径。软件运行时据实际计划、确认、成员及动作签发，接到 QualifiedNativeRuntime 的 launch / context / resources / control。负责人、作者、独立审阅者和独立验证器各自核真实证据。 |
| 软件配方 | SoftwareVerificationApprovals.preflight 按原计划、节点、原成员、确认附件和固定测试执行器登记。在 authorization 和 enforced-access 两处都要求同一个软件配方证据。尚无生产 QualifiedNativeRuntime 给出 softwareVerifications。 | 由合格宿主供应方从原确认材料与可用锁定验证器提供配方，沿用双证据入账。保持独立 QA、集成测试和必要作者自测的原要求。 |
| 作者 Git 投影 | BotAdmissionService.prepareNativeGit 和 BotNativeGitRegistration.prepare 已从原领取的隔离工作树准备真实对象库和只读原始 HEAD，exact receipt 带 Task、turn、attempt、WorkRun、物理路径和读写路径。wiring.resolveNativeLaunch 只做物理 checkout 验证，尚缺实际作者 config.toml / environments.toml 的生成及供给。 | 由主进程按精确有效 receipt 生成作者专用私有配置根，复用 fixedCandidateCommand 和 projectNativeGitAuthorPolicy。复验路径绑定、哈希及原版本，精确匹配原账号。目录 0700，文件 0600。配置根须按原 binding 跨代稳定，不能在订阅 CODEX_HOME 或共用供应商 Profile 根写入。 |
| 原生最终启动 | AgentTaskService.runInput 将实际 ManagedLaunchObservation 传给 contextForLaunch。BotContextRuntime 在获得真实 capability 和许可后已生成独立执行器逻辑。AgentRunService 已用许可的具名 profile 和终态实际 options 取证。 | 实现生产 nativeGitAuthorForLaunch / verifyEffectiveLaunch，映射许可到确切 receipt、worktree、运行配置和专用主进程桥。CodexAppServerInstance.verifyWriterConfig 既有逻辑会复验实际合并 config/read、唯一注册的工具桥、原生 thread 策略和工作目录，保持全部检查。 |
| 执行与收尾 | Worker 由既有 startMacCodexAuthorWorker / openCodexAuthorExecutor 打开。每个状态变化须经同实际角色的读齐回执和 nativeGit.beginEffect。host beforeNativeIssue 已以事务同步原作用域、预算和发行。文档资源 inspect 只认私有文档，drain 路径要求实际拥有者停止。 | 对软件作者返回已核的 isolated-worktree 资源/身份，并继续依赖现有 M14 资源与 Git 输入复验。活跃工作、旧 worker 排空和未知原键保护由现有真实边界继续独立核实。 |

## 已在真实边界执行的测试

- IS82 已用真实 Git 工作树和固定原生 Codex（回环响应）看到了后票原生启动与实际审后提交。前置审查及宿主资格是受控夹具。复用真实物理和配方，保持原证据边界。
- UIES84 的原生派发夹具先实际启动真实 Codex 0.173.0。第一回合在现行专用 worker 边界中进入原生终态。冷开从普通 AgentTaskService 入口恢复旧线程、binding 和正确 generation。第二回合人工替换待发 turnId 后在取得新许可前主动失败，测试只确认原生目录与旧线程历史恢复。其 fixtureProof、verifyEffectiveLaunch 和 first launch permit 都由夹具构造。
- UIE88 已接入真实订阅资格入口代码，回环/相关回归及旧 Claude 打包资格已证。源码的 Codex profileRuntimeFingerprint 目前专门以 readOnly=true 的宿主通道派生，作者启动还要独立供应确切作用域证明。不能把旧读资格消去 readOnly 重用。
- 本机锁定版本可读性已核对。Codex 固定二进制路径为 /private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex，SHA256 c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2。Xcode Git SHA256 775851091335fd0f0e3eba68e92667b95115208e57ad5ca312936d10edb9ffd3。

## 最小复验

在当前包对应的隔离冻结源码中，以打包 Electron 执行 vitest 且设置 ELECTRON_RUN_AS_NODE=1。其余路径沿用相同隔离 HOME/TMPDIR。各组可受限并行。

1. node_modules/vitest/vitest.mjs run src/main/core/bots/plan-service.test.ts -t 'A027/A038 prepares only the admitted Git baseline' --maxWorkers=1
2. node_modules/vitest/vitest.mjs run src/main/core/bots/native-git-author-command.test.ts src/main/core/bots/native-git-author-policy.test.ts src/main/core/agent/codex-managed-writer-policy.test.ts src/main/core/bots/codex-author-executor.test.ts --maxWorkers=2
3. node_modules/vitest/vitest.mjs run src/main/core/agent/agent-task-service.test.ts -t 'A027 native Git preparation reaches only its original managed launch' --maxWorkers=1
4. 新增的生产接线证据需覆盖真实 Git 正控和许可替换负控。原 scope/resolved config 可从实际文件取得且相同准备收据重取恒等。换 Task/turn/attempt/checkout，换配置原文件，伪造私有 Git 或插入不相干路径，应均在新发行前拒绝，旧 receipt 不重写。最后按现有独立真实作者的资格控制补全正式业务，不从夹具迁入假 Profile 或假验证器回执。

本轮没有执行上述命令，未启动 App、账号、原生 worker 或网络。正式用例状态维持原账。
