# DEV17 · B033 真 Git 工作副本及 A079 旧合法入口补验

**环境与证据：** WillYou 0.1.7 实际 mac-arm64 包；源 manifest 88423f30…（275+19，结束后逐条核验）；app.asar 74d1744d…、原生文件 broker 870f4b99…。独立真实 DB/HOME，无账号、实际 provider 或外部调用。逐证据 SHA、原始失败和源快照在 `coverage-final.json`。

| 正式编号 | 实际结果 | 边界 |
|---|---|---|
| M18-B032 | 原真实四配对、双范围交互 + 定向 7/7 绿；原3驱动红保留。详见相邻 `DEV17-E-B032/coverage-final.json`。 | OS clipboard/外部应用/native Save As 未执行，群无目标真实负例，不冒充正向 manual PTY。 |
| M18-B033 | 原 P1/P2/已有 task 三不同根 + 重开/缺失 4/4 绿；再用真实 production `GitWorkspaces.create` 生成已登记物理 git worktree，实际主根、实际独立 worktree 原确认链接和同原件关闭重开/失效 3/3 绿。主根与工作副本 Git HEAD 相同但工作文件 SHA、branch、路径、源 ID 不同，且文件/任务/Run计数均不变。先前真实 FileService 原 lease I 保留。 | 生产安全拒绝委派 child 另建 Work，原红留存；真实 Git worktree 通过合法独立普通已登记 Task 原入口打开，不冒充受管 child handoff/新 WorkRun。建议协调者按原 I/E 合同计整例。 |
| M17-A079 | E：原实际官方六岗/唯一团队1/1；新项目启动入口、原禅道全局详情、实际普通Task项目插件→管理→外部配置定向3/3。I：真实 final HostTools 权限分支1/1，3 原合法只读 ID + 3 惰性禁止操作名均拒绝，未执行外部操作或转发，普通 benign 控制回调仍可用。 | 原正式合同不连接外部。未启用/未登录/未调用禅道。现真实旧插件 v2.0.0 正好3只读能力、2 Skills（非写插件），旧普通入口保留。I 中 native actor/turn 是受控测试前置，而非真实 provider；E 是实际打包UI。可按原 I/E 合同整例建议通过。 |

**原红不抹去：** 真实 Git 初夹具正确拒绝 child 夺身份；合法独立 Task 续用同真实工作副本前置通过。A079 3 个原 E 驱动红（全局页面隐藏项目侧栏漏回主页 x2；旧插件能力错误假定读写 x1）→实际定向3/3。A079 本地 I 初次在已正确拒绝所有调用后因普通 synthetic fixture 自身创建 capability_runs +1 误判；另核该合法前置分账，保留同断言无外部调用，复验 1 selected PASS 与63 intentional deselected。上述不是业务红消失的伪造。

**释放：** 两组共6实际准确隔离 PID 66344/68710/74551/75900/79680/85686 均原正常退出 code0、signal=null，精确 ps absent、无 rendererError；两个正常 quit inspector 提前断开的原回执保留，没有强杀。无共同窗口、PTY、provider 或外部账号占用，已经释放给协调者。原文件及实际计数末态再次核验不变。公共生产代码、Git、结果账未修改。
