# M17-A064 冷开后定向继续和取消

从 [异常退出前保全的三个原请求](../M17-IES117-20261211T090119Z-targeted-work-restart/README.md) 冷开同一隔离包。真实 Claude/Codex 由本机响应夹具提供测试回应，产品界面和宿主产生实际操作与原生回合。

冷开后保留两个正式 Work 与普通任务的原请求。真实界面只继续 W1，原作者回合完成并释放。W2 原待领子输入经准确取消且无原生发行。普通任务通过原入口取消其原排队输入。实际界面、原生进程和 SQLite 的原键一致，三组起动、取消和时间顺序可追溯。 [实际回执](WORK-COLD-SELECTION/attempt-001/result.json) · [收尾复核](WORK-COLD-SELECTION/attempt-001/cleanup.json)
