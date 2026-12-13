# M17 软件验证受理前检查

2026-12-09，macOS arm64，分支 `feature/0.1.8`，基准提交 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。正式状态以[联合执行账](../../../执行与缺陷记录.md#a20-正式联合执行账)为准。

## A041 与 A107 固定运行器准入

- 原受理验证随包 Node 文件及锁定摘要，固定隔离策略在候选验证时才实际加载。修复后，共用受理入口用私有合成文件运行同一固定策略，验证授权样本可读、样本不可写、外侧合成文件不可读、私有临时目录可写可读。准备与受理都核实际结果。多个获准配方共用同一运行器时，在一次检查中合并其环境验证。合成文件与候选项目无关。隔离结果及运行器身份摘要进入原预检回执。[覆盖原失败](A107/preflight-red.json) · [用例复验](A107/preflight-green.json)
- 系统拒装隔离策略时，真实宿主受理服务返回原请求拒绝。另在正常环境首次准备通过后，将本轮私有预检目录置为不合格模式。接受前复查明确阻塞，原准备检查保留，同时终结收据记下最新阻塞原因。两种负例的 WorkRun、快照、计划节点、尝试和派发记录均为零。同键查询结果稳定，预检临时目录已清空。第一次漂移测试误读原准备字段，修正为终结检查后在同分支转绿。[系统拒装](A107/admission-negative-nested.json) · [原夹具失败](A107/fixture-drift-first-red.json) · [受理时权限变化](A107/admission-negative-drift.json)
- 正常系统中，实际固定 Node `v24.24.0` 连续三次返回同一策略摘要和隔离事实，现行宿主接受同一原请求。受控作者和 QA 前置经真实宿主、Git 及已审核用例得到各自报告。缺审核用例正文仍在发起 QA 前被拒。M17 原合同要求的生产软件作者原生写权限和实际独立 QA 身份仍待通过。[受理正向](A107/admission-positive.json) · [实际运行器版本及隔离原件](A107/native-preflight-observation.ndjson) · [真实执行原件](A107/live-software-role-gates.json) · [缺审核用例](A107/missing-block-actual.json)
- 增补证据列表满额对照。原授权证据列表已有 256 条时，准备与受理均通过。原授权引用全部保留，软件环境仍纳入原执行事实摘要。[容量原失败](A107/preflight-capacity-red.json) · [复验](A107/preflight-capacity-green.json) · [原准备及受理摘要](A107/full-evidence-receipts.json)

## A027 与 A103 项目输入和 Git 对象

用当前 Apple Git 在同一物理 pack 保存两个获准文件、同一 blob 的未准路径别名和另一不同未准 blob。生产项目输入服务仅交付两份批准路径的原字节。未准路径、错节点、替代范围或将 linked worktree 冒作原登记主库均拒绝。真实 linked worktree 通过同一 Git common 检查。只用已准文件初始化的独立仓库未通过该检查。三处仓库检查前后的 Git 头、树、状态和原物理记录一致。作者在不放宽未准文件读取的前提下实际写入、提交和完成结构化登记仍待取证。[实际 Git 与读范围](A103/packed-author-and-inputs.json) · [回归夹具](A103/a103-packed-inputs.test.ts)

## 整例复核

逐份核对 D22 与 D22-S1 实际归档。原 D22 有真实独立集成的 28 项结果，可作为复验参考。A038、A043 的原合同仍要求新隔离项目中同一正式运行的准确证据。实际时间线没有两位不同作者同时在原生执行的窗口，A049 仍缺该项。A073 的既有真实方法读取证据可复用，同一批准会话重开后的投影重建及换绑定拒旧仍待验证。[归档与原判据核对](remaining-whole-case-audit.json)

现行固定运行器的系统对照另行复验。实际缺库、真实已运行但结果失败、输出截断以及候选自行输出类似环境错误文字均按原状态处理。[实际系统测试](A107/actual-runner.vitest.json) · [原输出分类](A107/system-validator.json)

## 实包与回归

最终 macOS arm64 隔离包通过六项原生冒烟。通过实际界面打开 Bots，正常退出，SQLite 无旁文件。主进程和前端类型检查通过。常规回归 173 项通过，另启用的 11 项本机 Git 隔离回归均通过。共 184 项相关回归通过，本轮新增整例 0 条。[包与源码摘要](package-verification.json) · [隔离实包记录](actual-boot.json) · [冻结代码变更](A107/package-source-delta.sha256) · [回归与类型检查](regressions.json)
