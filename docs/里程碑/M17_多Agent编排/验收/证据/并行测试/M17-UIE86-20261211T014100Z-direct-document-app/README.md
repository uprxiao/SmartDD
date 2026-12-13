# M17-A005 单人文档实包正反复验

2026-12-11，macOS arm64，feature/0.1.8，基底 `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加本分支既有暂存实现。本轮复用 ASAR `437e07bc53030e2697f1a392e908fe3b0e26f8a0e8dd230822b0494d56fcf2ba`。驱动只绑定临时 HOME、数据目录、当前 App 进程和实际页面。业务动作经 CDP 输入实际页面。产品代码未变更。

打包 App 通过一次独立的本机 Profile 资格探针。该探针使用固定 Claude CLI 2.1.334，实际核自然及手动压缩、压缩后读取和原会话重开。监听拒绝非本轮 App 的请求。冷开同一隔离数据库后，原资格 ID 和摘要保持一致。第一次业务驱动在团队来源的选择器上停住，未发业务请求。纠正定位后，复用原项目和原 Bot 模板，通过界面创建同一团队。 [原资格](qualification-result.json) · [第一次驱动失败](business-attempt-001/live-result.json)

普通问答返回书架数量，保留原群消息和原 Task/Turn，Work 和 WorkRun 数不变。通过界面创建并确认单人私有文档，原生负责人读取原材料，通过宿主提交单阶段一个任务的计划，用原预检键受理。唯一作者直派、封存 V1、实际确定性验证并登记 AC1。应用待原运行安全收尾后交付，成果页显示 V1、验证和原交付收据。没有委派、独立审查记录或 Git 成果，项目文件字节保持。 [原界面回执](business-attempt-002/live-result.json) · [成果与自验](business-attempt-002/05-visible-original-delivery-and-v1-artifact.png)

沿同团队新建并通过页面保存一条适用 generic 模板的独立复核规则。原已交付 Work 的冻结旧规则仍可核。新 Work 提交同形状的单人计划，宿主明确返回 `rule-check-required`，界面显示冻结检查缺失，无启动预检、WorkRun 或成果。首次冷开在旧群筛选文案上停住，未写新规则和业务。改用有效页面定位后，保留原失误并完成反例。 [反例回执](negative-attempt-002/review-required-result.json) · [反例界面](negative-attempt-002/negative-required-review-blocked-in-app.png)

独立闭库确认原正例仅一个 WorkRun、一个 Attempt、一个 V1、一条自验证据、一条交付，且正反共五个实际原生业务回合都正常终结。各隔离 App 正常退出，目标调试和响应监听关闭。定向回归去重 202 项通过，含普通批次条件跳过的 11 项补跑。响应器的五项结构测试单独归档。 [闭库对账](closed-workflow.json) · [回归](regression-summary.json)

本轮模型响应由确定性的本机测试服务生成，覆盖真实 App 和实际 CLI/宿主协作。旧包的真实 Opus 业务证明已核对，当前包的 Claude 转发及多处宿主输入有变化。旧证据保留在原适用范围，当前包通过真实中转站的自然计划和业务执行仍待。A005 状态保持部分。 [旧基线差异](prior-model-evidence-scope.json) · [上一实际供应商包的原业务](../M17-IES15-20261209T143410Z-provider-work/A005/修复后/actual-work.json)
