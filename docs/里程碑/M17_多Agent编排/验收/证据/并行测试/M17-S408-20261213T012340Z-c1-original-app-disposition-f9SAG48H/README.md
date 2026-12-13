# C1 原隔离 App 正常退出与数据库完整性

原 App 收到标准退出请求。观察器在业务步骤已结束后仍占用原主进程调试连接，独立检查只退出该观察器。原 App 和本轮空闲 CLI 随后停止，两个回环监听已拒绝连接。无 App 终止信号，未观测到原子进程退出码。原库及 WAL、SHM 保留且哈希未改变，副本 quick_check 为 ok。未发出的原澄清保留，无正式 WorkRun 或活动准入。本项只归档系统收尾。

[实际结果](original-c1-app-disposition/attempt-001/result.json) · [清理回执](original-c1-app-disposition/attempt-001/cleanup.json) · [校验清单](original-c1-app-disposition/attempt-001/manifest.json)
