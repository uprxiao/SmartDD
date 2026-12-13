# M17-A061 · 正式集成派发的物理 Git 前后切点

`feature/0.1.8` / `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加本轮起始六路径暂存快照。原 A2.0 合同见阶段 `验收/测试用例.md:125`。本轮追加实际进程和同库 I 的两个子场景，正式用例仍部分。原 DEV26 对 `child_result_commit` 在 add/commit 前后做实物中断；这里的切点属于相同类型原 Work 的明确集成派发与真实两父提交，不重跑 DEV26 自动子提交。

| 场景 | 切点及实际恢复 |
| --- | --- |
| 合并前 | 实际本地候选和受控语义独审 PASS 已由生产仓库存放，正式集成 Attempt、精确 Git 基线、派发意图、预算、领取及原回合已记录。仅测试自有工作进程自 SIGKILL，源候选尚未实际合入。后继同 inode SQLite 走生产观察，原物理 HEAD 保持旧基线，`checkMerge` 只读发现缺精确源引用。 |
| 合并后 | 独立项目中，固定隔离夹具执行实际 `git merge --no-ff --no-edit <exact sha>`，退出 0，目标 HEAD 确为两个精确父提交，工作树干净。未提交任何正式集成成果/测试或完成回执，原 worker 自 SIGKILL。后继同 inode SQLite 只读识别真实合并后的原 SHA 和祖先，原文件、索引、引用保持。没有从 Git 对象推导正式专业集成通过。 |

两个后继均调用现行 `AgentStore.recoverOrphanRuns`、`BotWorkControl.recoverAtStartup`、`GitWorkspaces.recoverIntents`、`BotHostWorkRuntime.reconcile` 并重复查询同一个原 accepted 回执。原料与独审行、派发意图及持久数量不改，正式 Work 等待明确继续、原实际回合业务资格为 unknown、原 Attempt 无可核终态，Budget 未虚记 settled。明确继续请求因原占用待按原键核实被拒；无 Git 写命令、额外任务/回合/Run、重建、集成成果、交付或模型。两次预期自停导致 Vitest runner 记录 worker exited unexpectedly，这是实际故障注入。两次干净后继均 1/1 通过；早期测试 fixture 的恢复构造错误与已开始载体误标 queued 的原日志另存，已用相同修正源重跑最终两组。

专业资格由本机夹具提供受控前置。Git 合并是隔离测试 worker 执行的真实 Git 文件效果，没有使用真实模型、产品专业集成适配器、App 或真实系统 ACL。现行 `GitWorkspaces.recoverIntents` 只恢复 `auto_commit`、`child_result_commit` 与 `worktree_add`，正式 `native-dispatch-intent` 只绑定原业务派发和 Git 基线。产品没有可把一次实际原生 Git 合并与受准 actor、准确原审核/输入版本、事务前原意图、实际工作树身份、命令开始/结束及原 outcome 同源绑定的生产签发路径。正式原生集成的最低缺项是持久且不可重复的原证据身份，不可将只读 `checkMerge PASS`、同一个 Git HEAD 或普通 M14 提交回执充作该凭据。系统层及真实专业集成不计新通过。
