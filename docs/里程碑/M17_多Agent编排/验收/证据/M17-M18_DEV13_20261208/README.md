# DEV13 联合正式验收（2026-12-08）

- 基准 `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`，R1.0/T2.0/A2.0/B0.12 不变。[冻结 271 项源及 19 获准资产清单](DEV13-source-manifest.json) 和 [可恢复全量覆盖](DEV13-source-overlay.tar.gz)，[全证据 SHA256 清册](manifest.json)；只纳入本轮确认路径。
- 真实同毫秒跨群/Work FIFO 的 DEV12 双红：0053 增量迁移在同一 SQLite 接受事务内记录唯一递增共同序位，不改两条已有原队列的所有权，不按 wall clock 决定先后；历史升级明确标注来源。窄修修正先前缺序时提前登记写资源的另两业务红：先核共同序位及可就绪前序，前序只读 inspect 不登记目录队列，不启用全局锁。 [A 原独立复验](DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json)：原两同毫秒、原两缺序共享根测试均**相同测试源/断言**重放绿；第二窄版 16/16，另真实 0052→0053 旧库迁移事务1/1；原失败及初始夹具红保留。仍不是实际 Native 并行系统层通过。
- A036：实际原 M14 accepted 但未发行的明确终态 + 对应无发行预算收据 + 实际排空才可结束；TIMEOUT/EXITED 在这些正向事实且原通知存在时，输出精确同输入仅一次的安全重试合同，拒绝权限/不支持/任意启动错误或再次自动提交。 [四例受控原请求复验](DEV13-retry-target/vitest.json) 通过；相同任务、原子回执不更换，不证明真实模型自动调用后续链。
- A042/A105/B080：生产 M14 受管原回执不再将 16k 预览冒充原件；未确认／确证截断、非零退出、完整存储、原 Scope 与业务门各分账。[初始红](DEV13-red-native/timeline-red-2.log.txt)、[正确 38 个 timeline 测试](DEV13-green-native/timeline.json)及 [实际 1.1MB 原件缺失/恢复和同来源检查](DEV13-evidence-target-2/vitest.json)。原真实 M14 结果清单、原版本正文分页交给原实际派发来源；实际读取单独记账，终态有确证后宿主原归账只记一次，不能当专业/业务验收，当前终态证据失效与历史收据区别。未提供所谓模型自报的验证权威。
- [根级最终定向 U/I 120/120](DEV13-root-final-target/vitest.json)；早期不使用本项目 Electron ABI 的执行红、迁移初版测试表清单遗漏、原 fixture 给后接受请求更早的人工时钟造成的验收误口径全部保留，最终原顺序按真正接受次序，对照原断言与独立测试。两类型校验通过。
- [DEV13 独立实际打包](packaged-binaries-sha256.json) 六项 packaged smoke 通过；第一次缺隔离 HOME 下的 Rustup 默认工具链，[原失败](DEV13-package-rustup-red.txt)保留，使用已安装且锁定 1.92.0 编译器离线重建，无资源锁变更或发布。
- [后台原生选择器 probe](DEV13-select-probe/result.json) 键盘焦点虽实际到达原 select，真实选项及列表未改变，不能算通过；[精确独立原生菜单前台复验](DEV13-select-foreground/result.json) 使用 CUA 核同一私有 App URL、原生弹出菜单点击，真实选项值 claude-opus-5-5，列表 6→1，仅独立架构师；独立 PID 正常退出0。最后 CUA 观察 App quit 是驱动取得实际结果后的正常关闭，不重开；未修改 DOM 或业务数据。
- 真正生产资格供应方仍未安装：实际 provider/model/effort、原生同轮自主压缩与冻结恢复、逐路径和动作硬权限、实际可信专业验证器/测试执行证据仍需正式实现/实证，不能因上述数据/界面自动通过候选工作。先完成无需本人的工作；日常 App、真实账号及计费、提交推送、合并和发布不在本轮操作。
- 最新正式结果见 [187 条唯一执行账](../../执行与缺陷记录.md#a20-正式联合执行账)。

### 后续独立实测（同 DEV13 原包及冻结源）

- [独立 A 汇总](DEV13-A-final-formal/formal-dev13-dev14-a-final-results.md) / [实际逐项、原测试与 SHA](DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json)：原纯 U/I 的 A012/013/020/024/094 继续保持原层级通过；真实 SQLite/M14 原尝试、原结果及完整收据另核。B080 原 5 个显式不完整场景真实红全部保留，DEV14 才修正；[DEV14 复验](../M17-M18_DEV14_20261208/README.md)。原测试、命令、日志和合成工作原件见 [A 原路径映射](DEV13-A-final-formal/archived-original-paths.json)，其中 DEV14 记录归相邻 DEV14 档。
- [独立 B 实包报告](DEV13-E-B/coverage.md) / [每项原证及 SHA](DEV13-E-B/coverage.json)：B005/B008/B009/B012/B014 已达到此版实际 E 判据，核对历史原 U/I 后列为原基线层级整例；B066 此版再次核新装、重启与完整方法包损坏处理，不新增计数。B002/B015/B017 仍部分，B034 该版因复制的旧物理库 gate 绑定启动阻塞，未假称产品缺陷或通过；见 [DEV14a 原物理目录复验](../M17-M18_DEV14_20261208/README.md)。所有 6 次有 UI 的隔离实例正常退出，初始驱动红如实保留、原菜单点击结果有回执。 [B 归档原路径映射](DEV13-E-B/archived-original-paths.json)。
- 各原报告中的 `.log` 归档采用 `.log.txt`，字节未改；映射与清册可核。不归档测试 HOME、数据库、缓存、账号或安装包。
- **全量软件回归原始结果**（03:08）：[原始 Vitest](DEV13-frozen-regression/vitest.json)、[实际完整日志](DEV13-frozen-regression/output.txt) 与 exit1，217 文件（201 通过、5 有失败、11 跳过）；3,489 子测试中 3,459 通过、6 红、24 跳过。6 红实际均有原断言/堆栈：三个 Bot/Work/记忆测试和两个本机 Mail 迁移测试因原测试的期望迁移清单缺新 0053（数据库实际迁移成功），另一个原 M13 ZenTao 声明测试因冻结源未带九份已有 HEAD 跟踪的原研究输入而 ENOENT。DEV14b 只更正迁移测试清单后的原5条（含真实本机SMTP两条）全部定向绿，第6条用精确 HEAD 9 文件哈希补齐独立冻结副本后原断言绿，[独立逐失败对应](../M17-M18_DEV15_20261208/DEV15-A-final-exact/formal-dev15-a-exact-and-broad-results.json)。原 exit1、所有跳过及适用边界保持；这不是 DEV15 全量重跑，也不是正式 187 条计数。
