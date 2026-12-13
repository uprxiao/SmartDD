# M17-A025 与 A041 真实宿主预检及权限边界

2026-12-09，macOS arm64。当前 `feature/0.1.8` 基线 `8acea80a7f27a85499dd20c9b18f88c815c0c067` 与 11 项已暂存覆盖。从 `missing-output-supplement-regression.test.ts` 提取受控 M14/Claude 探针与私有载体。一次 worker，**3/3**，失败 0，跳过 0。启动、准备、复验、团队快照、实际本地 Git 路径和持久状态使用生产服务。原应用与供应商未启动。当前工作区并行编辑的 3 份 A040 文件未叠加，A025/A041 直接使用的生产路径哈希逐一与当前工作区核对。见 [源码核对](source-check.json)、[原终端日志](run.log.txt)、[Vitest](vitest.json)。

## A025 资格变更与原拒绝收据

原 Profile 资格已在同一个私有测试库的受控探针得到确认。原用户确认、冻结计划和真实本机 Git 读取范围通过实际准备。将同一公开模型设置的供应商身份修订从 1 改为 2 后，旧 `NativeProfileQualificationService.profileProof` 无当前资格。原 `BotLaunchService.acceptWork` 形成明确 `preflight-blocked` 收据，原先准备的 `checks` 保留通过，实际终态 `settlementChecks` 中 Profile 被阻断。无正式 WorkRun、子任务、尝试或冻结团队快照。

修订 2 重新通过受控原生资格探针后，重复旧 `acceptWork` 仍取得原拒收据。新请求引用该原拒收据，写唯一正式 Run、冻结团队和本机精确项目读授权。授权记录以新 qualification profile digest 为依据，并精确绑定真实 Git commit、blob 和原 UTF-8 文件 SHA-256。整个过程未新增原生子任务，Git HEAD、树、工作区状态和文件字节保持。见 [Profile 事务证据](profile-revision-and-git-launch.json)。

## A041 正式软件执行接线的反证

同一形态的真实本地 Git 项目参与生产预检。计划结构已通过 `BotPlanService`，各自有已被宿主记录完整读取的准备角色、真实冻结计划合同及受控 Profile 资格。两种断点均实际返回拒绝收据并保留 0 正式 Run、0 子任务、0 尝试、0 软件候选授权。原作者树与精确项目文件未变。

- [作者软件验证](software-author-validation.json) 请求真实可执行验证，缺当前 NativeDocument 文档专用适配允许的冻结文本检查，`实际必要验证器未核`。
- [独立软件 gate](independent-software-gate.json) 的作者和复核各自有合法文档验证，实际冻结团队规则为 `kind: test`，`实际软件测试或非当前规则不能由文档核对代替`。

DEV35 已有真实 Git 对象读路径和权限变更对照。DEV37 实包已见实际独立角色读取已提交文本。旧 Seatbelt 与同 SHA 作者/QA 进程证明系统实验可行。此次覆盖正式宿主服务为什么拒绝将这些证据当当前软件准入，未重跑旧 Seatbelt 实验。试验中的 Git 候选是私有合成数据。同 SHA 正向独立软件执行、系统硬只读、合法 scratch 和正式 S 仍需生产接线。最小生产路径及位置见 [接线核对](production-wiring.json)。

第一次夹具误将原预检 `checks` 当实际终态诊断。原日志、私有脚本和生产 SQLite 拒绝事件留在 [原第一次](attempt-01)，实际验收断言移到 `settlementChecks` 后整组复验。原拒绝事实保留。临时私有 Git/SQLite 及测试注入均清场。正式用例两条仍沿权威账各自状态计数。见 [清理](cleanup.json) 与 [原执行清单](manifest.json)。
