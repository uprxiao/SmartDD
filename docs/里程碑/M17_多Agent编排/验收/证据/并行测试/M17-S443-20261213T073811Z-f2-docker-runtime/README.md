# M17 F2 的本机 Docker 环境

范围为受准 Linux arm64 Python 容器配方的引擎前置。原用例状态不变。

# Docker Desktop 在磁盘耗尽后未恢复引擎

主机已恢复约 77 GiB 可用空间。Docker 后端原日志显示，2026-12-12 21:41:43（本机时间）Linux 虚拟机因写入日志时磁盘耗尽而请求关闭。当前本地 Docker API 版本查询返回 EOF，桌面状态无法读取。正常启动报告桌面后端已运行；一次正常重启在 45 秒内无法退出旧后端，未执行后续启动。保留现有数据和运行现场。A038、A043、A044 的正式环境需恢复后再核版本和固定 Linux arm64 镜像。

[实际结果](f2-local-engine/attempt-001/result.json) · [清理回执](f2-local-engine/attempt-001/cleanup.json) · [校验清单](f2-local-engine/attempt-001/manifest.json)
