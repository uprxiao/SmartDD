# B041 真实并发、旧新修订和 FIFO 验收通过

W1 持槽时 W2、W3 在同一稳定成员的旧、新修订下同时等待，同项目 A2 与跨项目 A3 在相同窗口真实执行，交集 2.506 秒。五个原作者执行完毕并释放，W1、W2、W3 依原序运行。成员页显示队列，「需要你」排除普通等待，「全部」恢复。实例更新未重置占用，编辑页无并发额度入口。W1 原封存成果的 216 条记录逐条通过。

B041 原 U/I/E 判据齐全。M17 A048 的第二种执行器仍待。此证据冻结时隔离 App 仍在收尾。

[实际结果](cross-revision-live-queue/attempt-001/result.json) · [清理回执](cross-revision-live-queue/attempt-001/cleanup.json) · [校验清单](cross-revision-live-queue/attempt-001/manifest.json)
# B041 真实隔离实例结束与原证据保留

本回合的正式判据早已核齐。作者完成后，附带复核及通知继续到原业务全部排空。保留原超时和正常退出回执。确认原测试观察器持有调试连接后只解除该观察器，原 App 和原 CLI 随正常退出停止。应用子进程原始退出码未取得。闭库同 inode，SQLite 完整。

[实际结果](cross-revision-live-queue/attempt-002/result.json) · [清理回执](cross-revision-live-queue/attempt-002/cleanup.json) · [校验清单](cross-revision-live-queue/attempt-002/manifest.json)
