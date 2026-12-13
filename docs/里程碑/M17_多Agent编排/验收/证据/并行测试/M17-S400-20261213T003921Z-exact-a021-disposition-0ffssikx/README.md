# 用户授权退出原隔离应用，核实进程收尾与原测试数据

原隔离应用确认收到正常退出请求。原观察驱动仍持有两条本机调试连接，等待原应用退出超时。核准两组严格对应连接后，仅结束已完成的观察驱动，未向应用或原 Codex 进程发信号。随后原 App、观察驱动和原两个作者相关进程均停止，原监听拒绝连接。独立副本 quick_check 正常，原数据库与残留 WAL、SHM 全部原样保留。原 App 的退出码未取得。物理清场不代表已补原业务排空回执。

[实际结果](exact-a021-disposition/attempt-001/result.json) · [清理回执](exact-a021-disposition/attempt-001/cleanup.json) · [校验清单](exact-a021-disposition/attempt-001/manifest.json)
