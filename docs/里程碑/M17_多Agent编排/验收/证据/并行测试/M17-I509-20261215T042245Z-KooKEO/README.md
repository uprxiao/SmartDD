# M17-A059 宿主退出后保留作者进程回执

2026-12-15 · I 部分。基线 7c7f00556，源文件哈希、系统、退出身份见 [结果](writer/attempt-001/result.json)。

原宿主消失后无法再等待原子进程退出。新增独立父进程，沿用原执行策略和标准流。输入结束前核对最后一棵进程树，等待原子进程正常退出才写入独立文件。宿主记录文件身份，重启后核对原进程出生时间、文件身份、最后和历史子进程及物理组。旧样本不能补作退出凭据。进程退出不能证明业务操作成功。

首次运行缺构建入口，嵌套沙箱拒绝启动，独立夹具初版缺系统加载路径而在回显前退出。修正夹具的系统读取范围后，原生产策略不变。类型检查初次发现四处管道可空类型，按固定 pipe 描述符修正。

Vitest 4.1.11，interrupted-writer、process-identity、mac-codex-author-worker、plan-service 四文件 193 通过、11 跳过（203.14s）。WILLYOU_PROJECT_TEXT_NATIVE=1 定向补跑 DEV118 和原 OS-confined candidate，嵌套沙箱下 11 失败（Git 回执缺失），获准在 macOS 原生环境同命令 11 通过（36.76s）。合计 204 项通过。node --test 分别运行 scripts/applications/writer-supervisor.test.mjs、build.test.mjs 各一项通过。pnpm typecheck 通过。

原生测试使用合成回显程序，覆盖正常 EOF、异常退出和临时宿主直接退出。SQLite 夹具覆盖文件替换、错配、缺项和仍在运行的子进程。原 R496 不补写。尚未在新实包验证真实作者、异常中断与恢复。未解除旧 unknown，仍需新授权续接、Z 先于 Y、复核交付和最终物理排空。
