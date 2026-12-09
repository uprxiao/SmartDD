# DEV-04A 实际 M14 资源队列、成员准入、预算与控制

2026-12-07，macOS arm64；基准 e62c1a7f1，R1.0/T2.0/A2.0；未改 B0.12。独立冻结源码的[69 个源路径](staged-source-files.json)与已暂存版本逐字节核对，[可恢复源码 patch](DEV04A-source.patch.txt)，[结果归档哈希](archive-manifest.json)。

- 0049 同库 4 表，成员稳定 ID 跨 Work 的实际占位、FIFO（未就绪请求不提前持有）、原实际 M14 待发送 turn、目录队列及资源身份、预算原键与未知占用在同事务认领；普通原有 owner／手动终端不抢占、不杀进程。受管任务的普通变更路径拒绝越过当前 Work，原有普通任务策略维持。
- Turn 数为宿主派发次数；实际金额未知不记作零，无所证实际硬限不得受理硬限。原所有者／预算、模型、档位及物理资源在原生前核对，启动未知保留占用，只凭准确原回执及实际安全排空释放。重启不自动发新原键；用户暂停／继续／取消意图与实际排空、结果终态分离。
- 正向角色资格、ACL、provider 用量或物理 drain 依赖明确注明的合成接口；真实 SQLite/文件/M14 队列和身份门通过指定 U/I，不是实际原生 ACL/方法/模型/epoch 与完整 Work 交付。生产默认未知能力保守受阻，后续 DEV-04B 实际 Driver/控制接线、DEV-05/06/07。

| 运行 | 实际证据 |
| --- | --- |
| 私有准备及初测 | [245/245](initial/vitest.json)，不重复计入；准备 exit 0 |
| Agent A | [313 通过、0 失败、1 既有显式跳过](A/result.json)（计划27、Work29、配置9、团队10、普通任务139、委派65/66、实际目录队列4、手动终端3、项目资源27） |
| Agent B | [84/84](B/result.json) |
| 邮件迁移复验 | [选中 2/2](mail-migration/result.json)，130 按 filter 未执行，仅合成本机 SMTP，无外部邮件。 |
| 类型检查 | [node 0](typecheck/node.exit)、[web 0](typecheck/web.exit) |

实际通过 399 项（313+84+2），无测试失败；原 M14 长等待的显式 skip（P3: actual FIFO holds a business approval over 61 seconds and then starts a full execution budget）不计通过，不代表资源时限真实验收。A 与邮件 runner 初次因父目录不存在未启动测试，建立唯一缺少的父目录后执行同一原命令一次；[原前置记录](initial/mail-runner-prelaunch.txt)。B 未遇前置问题；所有原进程已退出。任何 A2.0 整条未提升为完整通过。
