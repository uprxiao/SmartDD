# F2 本机容器引擎再次核验

本机磁盘约有 122 GiB 可用。通过明确绑定的本机 Docker Desktop socket 查询服务端版本，实际仍返回 EOF，原三条 F2 用例的 Linux arm64 固定配方尚不能进入正式容器执行。已有 [原磁盘耗尽与错误回执](../M17-S443-20261213T073811Z-f2-docker-runtime/README.md)。

[当前引擎回执](f2-docker-desktop-readonly/attempt-001/engine-readiness.json) · [校验清单](f2-docker-desktop-readonly/attempt-001/manifest.json)

后续直接核对本机 Unix socket。健康与版本路径虽返回 HTTP 200，但没有 API 版本头，版本响应正文为空。实际 Docker 命令查询服务端版本与本地镜像均返回 EOF，Desktop 状态也无法取得。后端日志仍停留在原 VM 磁盘耗尽时段，本轮未取得可运行 Linux 容器的证据。用同一冻结生产代码运行隔离预检，作者和独立验收入口都返回已冻结的执行环境缺少原生库，临时预检目录已由原入口清理。

[后续 socket 与客户端复核](f2-docker-desktop-readonly/attempt-002/engine-endpoint-recheck.json) · [校验清单](f2-docker-desktop-readonly/attempt-002/manifest.json)

复核本机引擎套接字，健康和版本响应均为空，Docker CLI 仍返回 EOF。历史后端日志记录 Linux 虚拟机因磁盘写满而请求关闭。当前磁盘空间已恢复，容器测试所需的引擎响应仍缺。 [本机引擎诊断](f2-docker-desktop-readonly/attempt-003/engine-health-and-disk-full-shutdown.json)

R480 的 D21 离线准备已核。作者空仓与九份独立材料分开放置，原 28 项齐全。固定镜像、作者自验、独立观察及最终跑两次的配方已通过绑定器正负验证。正式执行仍依赖实际 Linux 引擎及当前集成版本。 [离线预检](f2-docker-desktop-readonly/attempt-004/verified-preflight.json) · [正式接续说明](f2-docker-desktop-readonly/attempt-004/HANDOFF.md)

R484 的生产计划校验已复验 A043 原后票延期，只有明确较晚负责票的对照通过。实际软件审批同时核独立终验角色、准确目标与全部 28 项，两次观察器范围固定。独立检查当前 Docker 后端仍持有指定套接字，Linux VM 最后实证为盘满后停止，服务端版本查询仍为 EOF。未运行正式容器用例。 [当前准入与本机引擎取证](a038-a043-runtime-and-admission/attempt-001/result.json) · [校验清单](a038-a043-runtime-and-admission/attempt-001/manifest.json)

本轮在宿主有 115 GiB 可用时尝试 Docker Desktop 的正常重启。停止阶段超时，原三个后端进程仍存活。随后的 macOS 正常打开请求已接受，服务端版本查询仍为 EOF，未出现 Linux 虚拟机进程。 [正常恢复尝试与实际退出回执](f2-docker-desktop-readonly/attempt-005/result.json)

核对此前正常重启后的进程身份。三个仍持有监听的 Docker Desktop 后端保留盘满前的原出生时间，后端、VM 日志及虚拟磁盘停留在 Linux 引擎因盘满停止的时段。宿主约有 113 GiB 可用，指定虚拟磁盘未观察到后端文件句柄。F2 锁定的 Docker Desktop 路径与本机套接字仍无可用引擎，备用套接字指向同一个目录。 [后端出生、虚拟磁盘及配方核对](f2-docker-desktop-readonly/attempt-006/result.json)

在复核生产套接字仍为空响应、旧进程出生身份匹配、虚拟磁盘未观察到打开句柄后，调用官方正常停止命令。约 30 秒后退出码 1，Docker 明确报告三个旧后端仍在运行。独立复核三个仍是原进程。未进入重启阶段。F2 强制停止等待用户决定。 [正常停止实际回执](f2-docker-desktop-readonly/attempt-007/result.json) · [Docker 正常与强制停止说明](https://docs.docker.com/reference/cli/docker/desktop/stop/)

R489 已复核 A038 同场 F2 接续入口。入口先只读核原套接字、Linux arm64 及已缓存的固定镜像，再进入实包。A043 从原批准配方复验延期和独立两轮终验的生产审批；先保留两例各自的业务判据。当前一轮未进入 Docker 或实包。 [R489 容器入口和审批预检](a038-a043-runtime-and-admission/attempt-002/result.json)
