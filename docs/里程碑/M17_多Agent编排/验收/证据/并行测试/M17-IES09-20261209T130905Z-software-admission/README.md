# M17 正式受理与独立软件用例

2026-12-09，macOS 26.6.1 arm64，`feature/0.1.8`，Git `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加[本轮源码覆盖](A041/package-source-delta.sha256)。正式用例状态见[联合执行账](../../../执行与缺陷记录.md#m17-正式-a20108-条)。

## A041 软件运行器与原受理

- 旧代码在包内固定路径放入另一个普通可执行文件时，只核对配方声明的摘要，真实受理仍创建了一个 WorkRun、一份快照和一条软件授权。新代码读取执行文件，核对实际 SHA-256 及读取前后的物理身份。文件不存在和文件字节错误均在原预检拒绝，三类记录均为零。同一已验证的文件缓存绑定物理身份和修改时间，身份变化后重新核验。[原问题原件](A041/packaged-resource-admission-old-red.json) · [原断言失败](A041/packaged-preflight-red.vitest.json) · [相同输入复验](A041/packaged-preflight-green.vitest.json)
- 共用受理服务收取合资格宿主适配器提交的配方，逐项核对已冻结的具体成员、软件候选、作者自验及独立 QA 判据。原授权和强制访问两个检查须各有唯一同摘要证据。配方随原执行事实锁定；计划封存、适配器登记与软件授权在原事务内完成。
- SQLite 真事务复验用官方原 Node 完成受理及同键冷重开。缺配方、证据缺失或重复、同 inode 换字节、配方漂移均被拒绝；在已封计划后发生文件变化，原计划、工作快照及授权一并回滚。另发现同一作者有两个实施成果时，旧的去重键将第二份授权误拒，修复后两份各自登记，缺任一个成果或预定验证键均不能受理。[新合同行为回归 8 项](A041/per-output-fixed-full.vitest.json) · [多成果原失败](A041/separate-each-output.vitest.json) · [多成果复验](A041/separate-each-output-green-observation.json) · [事务回滚](A041/shared-qualification-transaction-rollback.json)
- 允许独立 QA 在原受理之后编制并完成覆盖审核。受理原件只封存实际 Node、测试入口、必要文件及从独立覆盖中获取用例的授权。已获独立覆盖的原用例正文和原证据随实际执行固定，未提供可运行用例块时不签发。以受控成员前置调用真实宿主服务，官方 Node `v24.24.0` 在真实 Git 候选和 macOS 隔离上执行两条实际用例，通过；另一个缺用例块的同合同场景未启动。[实跑结果](A041/late-run.vitest.json) · [受理与运行完整记录](A041/late-live-software-role-gates.json) · [缺用例块](A041/late-missing-block-actual.json)
- 目前产品的文档适配器尚不具备实际软件作者的工作树写入权限。仍需通过真实作者、独立复核者和 QA 的原生工作流供给生产授权并完成原合同。A041 和 A107 尚未整条通过。
- 将独立 QA 的实际用例接到同一共用受理入口后再运行，合法配置通过，缺用例块仍明确拒绝且无原执行收据。[共用入口到实际执行的端到端控制测试](A041/shared-late-run.vitest.json) · [从同一受理到原报告](A041/shared-late-live-software-role-gates.json)

## A014 与 A019 实包复验

- 实包 `994680d0…` 中 A014 完成 5 项真实界面核对及同物理库重开。原撤回保留请求与回执且无 Run；先获受理的工作只保留唯一原 Run。两次真实 App 正常退出；同构建源另有双连接和幂等 2 项复验。[实包证据](A014/result.json) · [集成回归](A014/a014-unit.json)
- 同包 A019 完成 5 项 E 原步骤，核查三张原票、合流双 SHA、三原尝试、三份实体成果与交付；两个未封存候选没有派发。起始旧夹具的假 legacy 默认配置被实际 App 清除，核实只变化这一标记后重新执行 E，前后全部 68 个保护表与三个实体成果不变。隔离 App 正常退出。[首启校准](A019/profile-normalization-audit.json) · [实包证据](A019/result.json)
- 两条用例都曾通过，当前复验补 E 层证据，不重复计数。[完整清单](latest-a014-a019-manifest.json)

## 最终包与回归

最终 macOS arm64 测试包完成构建与六项原生冒烟，Bots 页面实际打开，正常退出且无数据库旁文件。首次冒烟在加载私有驱动时发现引用路径错误，修正后复验同一包。使用最终包内锁定 Node，通过共用受理运行原先合法对照并正确拒绝缺用例块。主进程和前端类型检查通过，定向回归 147 条通过、11 条跳过。有限回合预算在受理前变化时也正确保留原键并终结拒绝。[最终包](A041/package-verification.json) · [首次夹具失败](A041/package-boot-import-red.txt) · [实际启动](A041/actual-boot.json) · [包内两项复验](A041/final-app-run.vitest.json) · [实际报告](A041/final-app-live-software-role-gates.json) · [类型检查](A041/final-typecheck.json) · [回归](A041/final-regression.json) · [预算专项](A041/supplemental-managed-budget.json)
