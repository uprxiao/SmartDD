# M17-A058 正常退出后续接原队列

2026-12-11 在 macOS 26.6.1 arm64 上使用 feature/0.1.8 的冻结打包版。源码起点为 8acea80a7f27a85499dd20c9b18f88c815c0c067，包 ASAR SHA256 为 437e07bc53030e2697f1a392e908fe3b0e26f8a0e8dd230822b0494d56fcf2ba。任务为私有合成文档，同一成员和生产队列，使用实包和原生 Claude CLI 2.1.334。模型答复由本机环回夹具提供。界面操作均通过隔离目标，原生退出确认单独取证。[封包核对](A058-original-queue/fixtures/package-verified.json) · [模型资格与原生身份](A058-original-queue/fixtures/qualification-result.json)

| 原步骤 | 本轮实测 |
| --- | --- |
| 1. 正常退出并保留原任务 | 在真实界面受理两项工作。成员执行已有普通回合，两条原输入停在序位 6、7。另有一项已交付对照。向隔离实例发送退出后，系统弹窗呈现三项未完成输入。用原生辅助功能按准确应用路径核对特有标题与焦点，确认退出。App 退出码 0，闭库后两条原输入仍为 accepted，发行记录均为空。 |
| 2. 冷开且未按继续 | 同一物理数据库恢复为等待继续。观察 2.25 秒，跨两次约一秒的协调周期，待发原任务保持原键与序位，无新增发行。 |
| 3. 点击继续并重复 | 先点原队首，原键一次发行，重复点击显示「原继续请求仍在运行或唤醒待核」。该回合后续读取被夹具误拒。修正门闩后保留该失败原键，另选尚未发行的第二条原任务，重复点击再次被拦。 |
| 4. 跟踪原任务及其他工作 | 第二条原任务保留原 Task、turn、输入键、正文、来源、确认稿和原序位 7。原生发行一次，回合完成，原继续决定一条。其他工作在续接期间原记录保持，已交付对照保持。独立只读复核实际闭库数据。所选 Work 在最后快照仍显示运行中。 |

[待发原回执与首次正常关库](A058-original-queue/attempt-002/closed-before-reopen.json) · [冷启动前快照](A058-original-queue/attempt-005/second-cold-before-click.json) · [重复继续拦截截图](A058-original-queue/attempt-005/second-cold-repeat-continue-refused.png) · [独立闭库核验](A058-original-queue/attempt-005/second-cold-closed-audit.json)

已保留标题定位红、门闩误判红、SQLite 行原型比较红及各自收尾。终态轮次在 App 正常退出后遇到私有日志名称冲突，驱动退出码 1。随后独立确认 App 退出码 0、两监听已关闭、无 WAL／SHM、SQLite 完整性与外键检查通过，且未重新发送原输入。驱动内旧摘要 queues[].task 实为来源类别。真实 Task 使用数据库快照 lead 和 admissions[].task_id 交叉核对。

**A058 维持部分。** 已补 I/E/S 的实包续接、原回执和正常退出证据。原 F3 的三票、每票两条 AC、实际原生软件工作及 Git worktree 全链仍需同场验收。本轮新增整例通过 0，未改生产代码。

## 关联 A062 资格回归

本机 Codex 显示已有 ChatGPT 订阅登录。当前生产 Bot 资格入口只支持 API Claude，原生 Codex 工作资格仍待接入。工作区的 SQLite 模块 ABI 与 Electron 不匹配，在同源的隔离冻结构建中两套回归 112/112 通过。此处记录单元与集成回归，A062 保持部分。[资格回归和环境复验](A062-qualification/attempt-001/result.json)
