# F2 本机容器引擎再次核验

本机磁盘约有 122 GiB 可用。通过明确绑定的本机 Docker Desktop socket 查询服务端版本，实际仍返回 EOF，原三条 F2 用例的 Linux arm64 固定配方尚不能进入正式容器执行。已有 [原磁盘耗尽与错误回执](../M17-S443-20261213T073811Z-f2-docker-runtime/README.md)。

[当前引擎回执](f2-docker-desktop-readonly/attempt-001/engine-readiness.json) · [校验清单](f2-docker-desktop-readonly/attempt-001/manifest.json)

后续直接核对本机 Unix socket。健康与版本路径虽返回 HTTP 200，但没有 API 版本头，版本响应正文为空。实际 Docker 命令查询服务端版本与本地镜像均返回 EOF，Desktop 状态也无法取得。后端日志仍停留在原 VM 磁盘耗尽时段，本轮未取得可运行 Linux 容器的证据。用同一冻结生产代码运行隔离预检，作者和独立验收入口都返回已冻结的执行环境缺少原生库，临时预检目录已由原入口清理。

[后续 socket 与客户端复核](f2-docker-desktop-readonly/attempt-002/engine-endpoint-recheck.json) · [校验清单](f2-docker-desktop-readonly/attempt-002/manifest.json)

复核本机引擎套接字，健康和版本响应均为空，Docker CLI 仍返回 EOF。历史后端日志记录 Linux 虚拟机因磁盘写满而请求关闭。当前磁盘空间已恢复，容器测试所需的引擎响应仍缺。 [本机引擎诊断](f2-docker-desktop-readonly/attempt-003/engine-health-and-disk-full-shutdown.json)

R480 的 D21 离线准备已核。作者空仓与九份独立材料分开放置，原 28 项齐全。固定镜像、作者自验、独立观察及最终跑两次的配方已通过绑定器正负验证。正式执行仍依赖实际 Linux 引擎及当前集成版本。 [离线预检](f2-docker-desktop-readonly/attempt-004/verified-preflight.json) · [正式接续说明](f2-docker-desktop-readonly/attempt-004/HANDOFF.md)
