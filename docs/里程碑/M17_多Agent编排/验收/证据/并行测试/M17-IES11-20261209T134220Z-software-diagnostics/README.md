# M17 缺成果提示及软件验证阻塞

2026-12-09，macOS arm64，分支 `feature/0.1.8`，基底提交 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。原正式用例的状态以[联合执行账](../../../执行与缺陷记录.md#a20-正式联合执行账)为准。

## A028 原终态与补证资格

- 在隔离实包 `4a12db0b…` 读取原任务、完整已消费结果和原尝试。原终态核验通过，仍缺约定产物 `out`，宿主质量门保持 `BLOCKED`。真实界面可查原任务尾文及结果收据，成果、复核和交付均为零。当前受管资格不足，旧界面隐藏了缺成果详情。现场没有补证决定。首次测试预期存在入口，看到实际空列表后停止并保留现场。两次隔离启动均正常关闭，原业务对象、15 张监控表及同一物理 SQLite 保持一致。[旧包实际页面及门禁](A028/original-package.json) · [第一次原观察](A028/original-first-where-stopped.json) · [独立闭库](A028/closed-physical-adjudication.json)
- 行为回归复现已核终态与已知缺成果在当前无资格时消失。修复后显示原缺项及当前续接权限未核实，只有通过原权限校验时才提供授权操作。原可用资格下的拒绝、授权和单次续接，以及已归档来源的只读边界沿用原测试。当前真实软件原任务的同一作者重新取得合法权限、核对精确 Git 候选并完成正式提交仍待。[原两处失败](A028/a028-red.json)
- 最终 `703ff6a4…` 实包在同一物理库执行 6 次实际界面操作。缺成果和当前续接权限的两段提示可见，补证按钮和表单均未出现。查看原任务尾文、精确收据及成果页后确认无新增决定、尝试、成果或交付。隔离 App 正常退出，原 15 张业务表与原结果不变。[同物理库预检](A028/same-root-preflight.json) · [新版实包及闭库结果](A028/final-package.json) · [实际界面](A028/A028-4-blocked-diagnostic-visible-and-no-supplement-control.png)

## A107 尚未开始的软件验证环境阻塞

- 原实际固定验证器在加载 macOS 隔离策略时被系统明确拒绝。旧宿主给原请求登记 `unknown` 且无原因；用相同合成输入新建真实 Git 候选，并使用同一固定 Node 和原宿主规则复验，现保留 `blocked` 与 `sandbox-unavailable`，同键查询和重复请求都复用原收据。候选未运行、未产生软件报告和专业通过，清场后私有运行目录为空。首次准备的固定 Node 路径与验包目录不一致，宿主在实际测试前拒绝。调整夹具路径后复现预期失败。[准备时原拒绝](A107/fixture-first-red.json) · [旧状态](A107/actual-red-host-verdict.json) · [修复后状态](A107/actual-green-host-verdict.json) · [同键与质量门复验](A107/managed-seatbelt-blocked.json)
- 独立实际缺动态库留明确阻塞原因，恢复后同原 Git 的 UTF-8 用例通过，已运行但空输出的用例失败，截断未能完成的用例保持未知。另在实际启动成功的候选里输出类似隔离错误文字，按真正业务失败记录。固定用例模式拒绝改动原获准期望。曾在允许后续签发独立覆盖的模式中运行固定用例负测，产生了独立覆盖下的实际结果。随后按原固定模式复验。两种模式分开保留证据。[缺库](A107/system-loader-observation.json) · [正常环境及输出对照](A107/system-validator.json) · [候选实际失败](A107/actual-entry-error-text.json) · [固定用例模式](A107/host-normal-fixed-plan.json) · [后续覆盖模式](A107/host-normal-regression.json) · [后续覆盖正向和实际报告](A107/late-reviewed-cases-positive.json)
- 另核主进程生产适配器仅支持有界私有文档与已批准项目版本读取。正式软件作者的实际候选写权限、Git 元数据边界及独立 QA 环境绑定仍缺。[软件作者权限核查](A107/software-author-scope.md)

## 正式计数与回归

主进程和前端类型检查通过。常规回归 173 项通过，11 项本机隔离 Git 用例另行启用并全部通过，合计 184 项。最终包通过六项原生冒烟及 A028 的实际隔离应用复验。A028、A107 的正式状态均仍为部分，本次新增整例通过数为 0。[回归](regressions.json) · [实包验真](package-verification.json) · [冻结源码变更](package-source-delta.sha256)
