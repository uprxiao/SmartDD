# B016 两次正式交付与隔离实例有序退出

默认与显式两个已接受的 Work 都正式交付。无在途回合或未释放准入。原 App 接受正常退出，已结束业务动作的原 Node 观察器仍保持调试连接。独立核对后只结束该观察器，原 App 及本机监听随即退出。原库及 WAL、SHM 哈希不变，副本完整性检查通过。未观测到原 App 的子进程退出码。

[实际结果](b016-app-disposition/attempt-001/result.json) · [清理回执](b016-app-disposition/attempt-001/cleanup.json) · [校验清单](b016-app-disposition/attempt-001/manifest.json)
