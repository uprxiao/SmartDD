# 当前签包冻结源码的主进程回归

冻结源使用对应签包的 Electron-as-Node 和原生 SQLite ABI 146。主进程连线、会话生命周期、工作计划、真实执行器资格、启动和团队六个测试文件通过 412 项，原生 Git 条件项 11 个另列。本轮独立回归没有新增正式用例通过。

[实际结果](current-host-regression/attempt-001/result.json) · [清理回执](current-host-regression/attempt-001/cleanup.json) · [校验清单](current-host-regression/attempt-001/manifest.json)
