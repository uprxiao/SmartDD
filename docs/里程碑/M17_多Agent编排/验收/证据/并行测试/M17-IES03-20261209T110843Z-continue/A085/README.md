# M17-A085 文件模板、证据和版本集成复验

2026-12-09，macOS arm64，`feature/0.1.8` 的 `8acea80a7f27a85499dd20c9b18f88c815c0c067`，另带开工时暂存的六个源码覆盖文件。`source-check.json` 记录当前工作区与私有冻结源的一致性、实际测试核心代码及 Electron 文件哈希。单个测试进程，`./run.zsh`，一文件 **2/2**，通过 2，失败 0，跳过 0。

- 原步骤 1 与 2。由实际候选计划冻结并经 `BotArtifactService` 封存全部 16 个模板的 V1 真实 Markdown。逐件核对象 SHA-256、文件头、角色与 Task/Run/Turn、合同及输入摘要和精确读取。实施模板另由真实隔离 Git 工作树、实际变更及 commit 经 `M14GitArtifactAuthority` 和 `M14GitInputAuthority` 核验，原项目 main 未推进。未知模板及错误模板版本在计划校验被拒，留下两个拒绝回执，未产生 Run 或节点。缺验收段、错模板正文、空验收段、尝试覆盖类型/版本/作者/输入，错误实际 Task/Run/Turn 及缺少 Git 证明均被拒。两次私有 SQLite 投影故障模拟发现错版本或错类型即拒绝读取，完成后恢复原行及原文件字节。结果见 [template-matrix.json](template-matrix.json)，实际留存原件见 [authored-artifacts](authored-artifacts)。
- 原步骤 2 至 4 局部。实际证据注册和审核门拒绝只有 PASS、仿回执的助手消息、虚构回执及证据 ID、出口 0 的传输证据、其他作者证据和错摘要。两次新旧版本独立核对使用实际文件字节，V1 历史仅有原 FAIL，V2 当前仅有精确独立 PASS。原 V1 真实输入链与旧审核对象进入当前 V2 通路时被拒绝，拒绝前后 SQLite 业务记录和事件相等。只读 SQLite 隔离连接复核正好两个审核回执，交付门保持未满足。见 [proof-and-input.json](proof-and-input.json)、[原 V1](review-v1-original.md) 与 [原 V2](review-v2-original.md)。
- 先前 DEV09 验过 generic 实际事务、损坏文件及跨 Work 拒绝，另有 16 类模板渲染层。DEV12 验过固定入口的受控绑定更新与隔离原件，DEV38 验过真实独立文档判据下受控的 V1 FAIL 到 V2 PASS。本轮新增服务写入模板矩阵、外来原证据/纯文本/原始传输的否例、真实旧输入的持久断言。

演练通过受控 M14 算子记录、真实产品服务、私有 SQLite 与真实本机 Git。角色、授权前置及终态由夹具控制，假 exit0 来自保留条目而无真实命令执行。仍欠实际合法 V1 PASS 在升版后的原下游失效分支、原固定读入口和真实原生 ACL 的联合操作，以及打包 App E。A085 维持部分。

`attempt-01` 记录模板矩阵调用点及历史查询名有误，`attempt-02` 与 `attempt-03` 记录夹具未带两次拒绝计划之后的原修订及修订理由，`attempt-04` 记录修正后的模板子组。末次 `run.log`、`vitest.json` 为两组一起跑通过的原结果。夹具 SQLite、原 Work 根、原 Git 工作副本和临时测试均在退出时释放。保留可独立验 SHA-256 的 Markdown 与身份/路径记录，SQLite 与 Work 根无法从本证据目录重开为 App 夹具。清理见 [cleanup.json](cleanup.json)；本地结果及清单见 [local-summary.json](local-summary.json) 和 [manifest.json](manifest.json)。
