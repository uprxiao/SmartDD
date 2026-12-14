# A102 隔离实包退出与闭库

原 App 接收一次正常退出后，测试控制器仍持有原主进程调试连接，阻碍进程完成退出。只结束已完成的测试控制器，App 随后自行退出。复核同一原 PID、原生载体及两个回环端口已释放，原 SQLite 无 WAL／SHM，完整性检查为 ok，业务摘要与退出前一致。新观察者未获得原子进程退出码，本档案以原 App 停止、端口关闭和闭库结果为准。

[闭库核验](verified-closed.json) · [控制器断开记录](finished-driver-disconnect-intent.json)
