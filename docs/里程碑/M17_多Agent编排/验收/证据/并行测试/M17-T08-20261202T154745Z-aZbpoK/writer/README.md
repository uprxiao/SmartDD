# M17-T08 R6 全写入入口补充验证（WRITERS）

基线：生产冻结 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，R0.3/T0.8/A0.7、R5 摘要 SHA 校验四项通过，独立 git archive + 克隆依赖；应用的补丁仅为 R5 已归档 `combined-final-candidate.patch`，没有新增生产实现。真实 SQLite、真实本地 Git、真实本机 PTY；模型/Agent 原生驱动使用离线协议替身，进程排空由夹具提供，不能作真实 Agent 执行结论。

## 四条实际服务探针

| ID | 实际行为／事实 | 判定及覆盖边界 |
|---|---|---|
| W01 | 同一任务两个实际 `DelegationService.acquireBusiness` 租约，首次释放/重复释放仍 held、businessBusy；待 M17 claim 入 FIFO 后后继同根业务未入场；异根业务可以取得；最后一次释放持久 owner 变 released，W 先开始，后继再获 active，重复释放不重复交接。 | 通过：候选同一 host 内普通业务租约与 M17 FIFO/释放。不是所有宿主业务 handler、审批状态机、真实外部作用。 |
| W02 | 持业务 shared owner、run_id=null 时关闭协调器/连接并重新打开实际 DB；原 owner held，自己不重新取得，待 W 保持 queued，无启动；异根正常。 | 通过：候选显式保守恢复。模拟重开，不是 OS SIGKILL；没有可证的作用结果／退出身份则不能释放，不提供修复工具。 |
| W03 | 实际 AgentManualTerminals + PtyManager、独立 HOME、私有目录内固定无害文件验证之后，普通手动终端仍存活；候选 W 进入 active，手动 shell 没有候选持有记录；随后关闭实际 shell、再结束离线 turn。 | **缺项**：人工 shell 生命周期未进入候选账本。未做并发真实写入，未假设用户绕过或恶意操作。不能声称所有写入都隔离，且现存 shell 与用户可继续使用的产品约定需要确认。 |
| W04 | 实际 GitWorkspaces.create，在隔离 repo 完成真实 `worktree add`，人为在写入完成/服务回执之前加门闩；实际数据库为 preparing 时 W 可 active、父/子无候选 shared owner；释放门闩后 ready、依赖 skipped。 | **缺项**：单独 Git 准备服务未给候选提供前置占用/回执；仅直接服务层与确定性门闩，不等同完整 DelegationService 调用链，更不证明真实同时写坏 .git。 |

attempt-001：W01–W03 3/3 断言成功；attempt-004 再执行含 W04 的四项 4/4，前 3 结果一致。绿色断言包含确认缺项，不是 4 个准入通过。数据库抽取及原始 checks、cleanup、执行日志保留；没有发布私有 sqlite 文件。

## 原有路径回归

attempt-002 六文件 55/56 通过，A66 离线 npm 安装失败 (-1)；根因：最初隔离 PATH 确实无 npm（npm-path-diagnosis.txt）。attempt-003 只补 PATH=/usr/local/bin:...，保持 npm offline，未改实现或用例，56/56 通过，0 skip。具体：host-business-requests 20；manual-terminal 3；git-workspaces 6；switching 24；owned-command native integration 1；pty-manager 2。native integration 使用本机已构建 helper 的私有副本及 SHA，真实进程组、取消／后台后代排空判据；不等同目录准入。switching 仍按原测试装配，不接 conditional 协调器，不能承诺启用候选之后既有预热体验兼容。R5 86 通过/1 跳过的条件分支回归和 13 项具体断言为前次记录，未在本轮重复计数。没有 App/Electron UI、账户、模型或外部服务。

## 结论

候选证明了普通 Agent turn 和业务 acquire 的部分共同账本语义，但 M17 独占不能以当前候选宣布完成：手动/首页终端、Root 与同一 git-common-dir 的 worktree 生命周期、M16 工作树准备/清理、宿主 job 与预热及 launch 投射的身份/释放契约仍未闭合。保留所见未知，不以统一强排队破坏独立会话既有并行，不替用户选择禁止手动终端或关闭全局预热。参见入口表 `entrypoints.md`。本轮仍属开发前专项证据，不是正式集成/生产迁移/验收。
