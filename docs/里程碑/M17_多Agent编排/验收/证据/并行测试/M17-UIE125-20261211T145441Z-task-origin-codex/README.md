# M17-A004 原任务转团队的 Codex 准入复验

在 macOS arm64 的隔离 WillYou 实包中，从项目新建普通任务，使用实际独立 Codex 订阅的 `gpt-6.2-sol/high` 完成原生对话。通过原普通任务菜单进入团队，保存一条同源未确认 Work，发送一条澄清。虽已具备实际宿主只读资格，当前包仍因原任务接管限定执行器而明确拒绝。闭库确认保留原 Task、消息和已完成的原生回合，澄清仅保存原拒绝回执，未创建负责人绑定、计划、预检或 WorkRun。两次更早的输入驱动停点发生在模型选择浮层，均正常退出且未下发任务。 [真实失败与闭库回执](A004/attempt-001/closed-origin-rejection.json)

缺陷位于 Work 准备和有效启动两处。准备继续核对既有宿主资格和原任务的 Profile、模型、档位及登记目录。启动仅对具有当前冻结订阅身份和有效宿主权限的只读会话进入同一物理目录及实际绑定判据。两个原红变绿，A004 定向 4 项、相关回归 172 项及 Node 和 Web 类型检查通过。 [受控回归与源码摘要](A004/attempt-002/controlled-regression.json)

修复包通过六项原生冒烟，渲染入口校验与前包一致。A004 和强相关 B025 暂为部分通过。F1 的软件执行及第二种真实执行器按原条件验收。 [修复包与源码校验](A004/attempt-002/package-verification.json)

修复包首次资格验证中，实际 Codex 在同一回合先读并提交，随后发生自然压缩。回合结束前无再次读取及验算调用，资格终止并保留失败回执。App 正常退出，原业务未发行。本轮只在明确失败终态后重新申请同一目标的资格。 [首次资格回执与原生事件顺序](A004/attempt-002/profile-first-qualification-failure.json)

同包再次验证通过真实自然和手动压缩、同一原会话恢复和当前资料重读。实包冷开复用新构建已核回执，在同一原 Task、Work 和原登记项目上重新进入团队，保留旧拒绝记录。负责人通过新的隔离只读原生会话完成实际澄清。原普通会话和新只读会话的 native binding 与物理工作根分别可核，App 内仍为同一 Task。原输入和普通回合在原 Task 可读，团队入口及只读原 Task 均回到同一 Work。闭库确认草案期间零正式 Run、计划和预检。 [资格复验](A004/attempt-002/profile-verified.json) · [澄清与原回执](A004/attempt-003/03-original-lead-clarification-visible.png) · [闭库对账](A004/attempt-003/closed-same-task-clarification.json)

再次冷开，通过原只读 Task 返回同一 Work，从页面确认同一个需求版本。实际负责人在原 Task 中完成规划回合，留下被拒的草案和一份通过结构校验的候选计划。候选未包含本次要求的软件实现，现场未操作启动预检，闭库确认零正式 WorkRun。当前原 Work 保留为已确认，正式软件计划、原生作者执行及实际受理和执行回执仍待。 [确认、计划与原生终态对账](A004/attempt-004/confirmed-original-work-result.json)
