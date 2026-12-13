# M17-A033 / M18-B040 复验前置和实际 M14 授权

预修复包 ASAR c1ddba18bf3a93c9ad9b15923782ce570024aa0d8bb46fd42bb6459c8e57f73a。源实现来自其冻结 build-source，本次未另打包或启动 App。M17-A033 原步骤 4–5，M18-B040 原步骤 1。前轮同 SHA 生产运行器故障及恢复仍是独立局部实据，本轮使用仓库原有的定向受阻输入来验证实际 M14 和 Host。

- 用原计划服务的 Work、计划、作者 V1 和独立审核成员，封存准确输入到审核尝试。审核人不同于原作者。保留结构化 BLOCKED 和失败数 0、准确 Task/Run/Turn 及冻结成员修订。原审核证据是定向测试输入。
- 创建本组实际物理私有路径，经生产 BotAdmissionService.tryClaim / beforeNativeIssue 与 AgentStore.endTurn / finishRun，核准确终态收据后调用 admissions.release。两侧排空事件由生产 API 形成，生产 M14AttemptLifecycleAuthority.completed 返回 true。资源判断、原生事实由仓库现有受控适配器模拟。未生成任何 Profile 资格。
- 原委派通知使用仓库现有测试的持久格式，含准确 child Task、委派、attempt、终态、留存回答引用及 notified_at。无模型、桌面或外部调用。
- 预修复质量层认可当前 V1 的原 BLOCKED，生产 Host 拒绝同版 verification-retry，真实 reserveReattempt 抛原错误，没有新尝试、admission、委派、原生回合或审核回执。删除同一 child-side release 事件，实际生命周期判否。漂移当前成果版本，实际质量层判否。两个差异仅在强制回滚的私有数据库事务内产生。
- 候选复验只替换 M14AttemptLifecycleAuthority 生产文件。新方法 authorizeVerificationRetry 对真已收尾且原通知在账的同一审核员允许，删除同一 child-side release 事件或者清空同一原通知时拒绝。候选 Native / Runtime / 生产软件复验由协调者独立验证。

## 合并真实软件夹具

保留实际软件组已冻结的 Work、计划、被审作者 V1、候选 Git SHA、原 QA 成员与修订以及已经独立覆盖的用例。复用 exercise.ts 从 review attempt 到 admissions.release 的实际 M14 形成步骤，把节点和成员换成该软件组的原 QA。用真实原 sandbox-unavailable 软件操作与结构化审核收据替代本轮定向受阻输入。此组没有准备专业 Profile。

1. 原独立 B 的 Task、能力 Run、Turn、delegation、agentAttempt 归属符合同一冻结 Work，且留存完成事件。
2. 同原终态回执登记完整 admission 排空。release 同时具有 host Work event 和原 child event，资源、后代、业务及实际队列已核安全。原结果已持久通知。
3. 环境恢复后经真实生产 reserveReattempt 为同一角色请求同一目标。仍按已获批当前权限核同一 child task 的原 delegation rework，来源权限失效或目标漂移时拒绝。
4. 用实际批准环境运行同一 Git SHA、同一用例及批准配方，登记真实新审核 PASS。旧 BLOCKED 历史、作者 V1 与失败链计数 0 保留。实际 App 和原生/S 继续遵循原联合判据。

原整例仍部分通过。M18-B040 第 2–4 步保留原验收状态。
