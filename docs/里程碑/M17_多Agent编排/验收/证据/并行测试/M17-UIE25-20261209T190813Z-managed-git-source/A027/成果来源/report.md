# M17-A027 / A103 正式软件作者成果收据

冻结源码是 feature/0.1.8 的 8acea80a7f27a85499dd20c9b18f88c815c0c067 加本次已打包变更，包内 ASAR 摘要为 82dcb6729b6cb45a1362822339c3bc882e62dbda1c137e7b794fc2e4a2463bbb。源码入口为 /private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f/build-source。私有夹具使用真实 SQLite、真实 Git、本机生产类以及人为生成的 Work actor 前置。

## 生产接线与已定位断点

| 正式边界 | 目前生产入口 | 绑定软件作者时需维持的断言 |
| --- | --- | --- |
| 受理与派发 | main/index.ts:324–328,406；NativeDocumentWorkRuntime.taskContract；host-tools.ts:200–231 | 先在原确认当时冻结实际仓、工作树基准、角色版本与 exact 文件权限。正式再派发重核原合同时保持同一 scope，原准备负责人的私有 cwd 不能用来推导作者的项目 Git。 |
| 原生最终启动与运行期 | main/index.ts:383–393；AgentRunService.open 最终 verifyEffectiveLaunch；assertIdleRunCurrent 和 managed verifyIssue | 同一 native driver/版本、冻结限制、checkout 物理身份、run/binding/generation/当前 turn 以及批准状态形成实际当前权限。启动参数核对与真实 OS 权限的正负证据对应，撤销必须能停止仍活跃的授权。 |
| 实际 Git 归属 | GitWorkspaces.create；assertRegisteredGitCheckout；M14GitArtifactAuthority.verifyGit 和 M14GitInputAuthority.verifyCandidate | 普通子工作树拥有原完成创建收据，身份完整到 checkout/repo/common/git dir；提交与原 base、批准写路径、工作树相同。正式本机作者上传的改变必须对应原提交字节和确切当前 HEAD。 |
| 正式成果 | BotHostTools 的 wy_work_submit_artifact → BotArtifactService.submit；事务前后重复核验 M14 Git | 现行 gitReceipt 只封 workspace/path/repo/branch/base/head/task/workRun/attempt；没有原生操作引用、当前绑定/回合、批准写租约及候选产生关系。现行 artifact metadata 保存提交动作角色身份，但只证明谁提交了引用。应在新正式 writer 合同范围内匹配可信作者完成收据与有效 scope，缺证或漂移保持 0 版本；原物理候选和写范围门同时保留。 |
| 独立复验 | M14EvidenceAuthority.commandObservation；SoftwareEvidenceAuthority.verify；BotQualityService 当前 artifact gates | 用原 `commandObservation` 指认原生任务/运行/回合、工具、退码和原顺序，保留 raw 观察的边界。原作者产生的操作证据与产品对封存目标运行的受准配方分别绑定同一确切候选；真实作者原生 RED/编辑/GREEN 与精确提交需独立取证。 |

## 精确结论与复验

冻结旧实现可由真实生产成果服务封存一个实际干净的 scope 内 Git 候选，尽管其当前 actor 对应的生产 M14 原生操作账为零。真实 Git 前置为由测试操作者产生的普通本机提交。没有改变生产路径，也没有假作原生成果。该缺项意味着接入新正式软件作者能力后，物理 Git 验证单独不能证明原作者来源。

当前版本的实现产物可先封存，再在该封存版本上做批准 author-self-test；现行 SoftwareEvidenceAuthority 以已经封存的 exact artifact ref 为输入。新增写入来源验证避免依赖尚未封存产物的后验语义 PASS。最小红绿接线可以把获准写执行器的持久原完成收据注入产物服务，确认可信签发范围、当前 attempt/native actor、有效写授权、原 workspace/base/head 及可重核原操作链。受理目标 SHA 改动、原生前轮、权限撤回或缺收据保留原拒绝和 0 新版本；未来实际作者正向应完成之后同一键唯一封存。

这是原 A027 第 3、4 步的本机 I 边界。三类实际批准 driver 的系统允许、拒绝和原撤回仍需按 A103 原流程。第二层 `registered` 版使用真实 GitWorkspaces.create，检验同一个已完成 worktree_add 收据的物理 checkout/repo 字段及 M14 两套核验。原生来源和实际 App 交互未执行，正式用例状态不变。

复跑先以冻结源的私有副本运行 `python3 attach.py`（手工登记对照）或 `python3 strengthen.py`（生产工作树创建），再执行同目录的 `run.sh observed|required` 或 `run-registered.sh registered-observed|registered-required`。两种期望使用同构输入。`observed` 描述现行行为，`required` 是未来正式 writer 来源门的目标断言。
