# M17-A027 / A038 / A103 发行前检查

生产 AgentRunService、AgentStore、真实项目 migrations、真正 Codex app-server driver. 子进程和 JSON-RPC 对端为既有内存 FakeChild/FakeAppServer。全部文件、权限、模型身份为本轮合成，SQLite 仅内存。未进行实际生产供应商请求、正式产品 Work 或系统 ACL 验收。

分别在真实挂起最新 full MCP 第二页时，由同线程、本地同服务器送 starting 或 failed，并确认 driver 确已收到该通知后回旧 connected 目录的尾页。两个反例要求宿主 beforeNative 没有进入，turn/start 为零，原 SQLite accepted turn 整行未变化，且收到零 account/read（非订阅）。稳定正控核目录回执之后才有一次宿主检查和一次固定批准权限的真实 driver turn/start。绝不靠时钟碰撞或调用 driver 私有状态。

准备阶段语法已检查。先由协调者提供独立冻结的生产差异文件，再拷到本根 source、写入 evidence/frozen-overlay.sha256、执行 /bin/sh /private/tmp/willyou-a027-writer-catalog.GjGadiot/run.sh。项目正常 test runner 使用 Electron Node-mode ABI，无窗口、无原生 Codex、无网络通过本夹具执行。
