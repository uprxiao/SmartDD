# DEV64：M17 A063 业务宿主生命周期互斥、防御修正与真实 App 守卫复验（2026-12-08）

按 R09/R33/A063 原需求做静态防御核查，未启动两个竞争业务宿主、未做攻击或越权复现。原 0054 当前 schema 路径的数据库事务门用于共同读访问和迁移独占，并非业务所有权；原 M14 装配按不同宿主 epoch 恢复上一运行，旧 owner 生存状态不应由新 epoch 推定。守卫在这里建立，不改业务角色、计划、准入、权限、预算或原未知/终态判据。

## 实现与兼容

- 在任何实际业务数据库打开及 M14/Bot 恢复之前，主进程获取正好同 canonical userData 的专用 `.business-host-owner.sqlite` 持久独占门。复用既有经核 SQLite 协调协议，和旧 `.database-access.sqlite` shared/maintenance 门独立；两者不替代、持有到实际进程退出（不在异步清理前提前释放或删除）。旧已运行 macOS cooperative shared holder 阻止新兼容迁移，旧构建在新完整水位后被原 migration contract 拒绝。probe 模式也取得同一守门，而非新业务 epoch。
- 新迁移 `0055_business_host_epochs`（55→56）持久记真实有守门资格的宿主实例/PID/可得出生身份/精确门物理 binding。旧业务 active/preparing/stopping 有实际外部 owner 生存或未知未受此门保护时，在业务恢复前拒；可证停止的旧 owner 才允许原恢复。已受守门且相同物理 gate 的历史未知出生，只证明旧**业务宿主写权**已交接，不等于原生 CLI/后代/业务效果已安全、也不重发未知。旧非 macOS 仍无本轮实机跨版本旧持锁证，新同版本 gate 结构跨平台不冒旧平台在运行时的兼容实绩。
- [冻结 DEV64 349 文件](DEV64-source-manifest.json) SHA `ead3816f…ea29` 与 [可恢复 overlay](DEV64-source-overlay.tar.gz)、[19 个精确本轮暂存路径](owned-source-paths.txt)、[源暂存核对](source-stage-verification.json)。独立方案保留原 A2.0 不改。

## 回归与真实构建

- [初版15项](narrow/vitest.json)、[最终16项守门及物理进程/旧迁移](narrow-final/vitest.json)全绿。独立实际仅guard进程在同gate持有时新候选拒，另一独立根允许；normal exit及自有 guard-only SIGKILL 后精确 inode 可重领。旧 55 schema 持原shared时现行 `openManagedDatabase` 不迁移、数据和迁移记录原样；释放旧门后真实维护迁移、旧 55 清单 plan 拒，原业务保全。受控 legacy owner running/unknown 负不恢复，stopped 正向才原恢复；旧已守门无birth正向仅确认 owner交接，旧实际未知不冒子进程安全。Node/Web [冻结类型](frozen-types/) 均0。
- [冻结关联批次](frozen-regression-1/vitest.json) 118通过、1红：空库全量表名的旧预期遗漏本次已明确添加的 `business_host_epochs`。新增表/列/初始零行及55→56真实迁移正向仍保持；只补该**空库测试的确切表/列期望**，同整文件 [迁移31项](migration-oracle-retest/vitest.json) 全绿。该测试单文件后继变更并入后续冻结构建，DEV64 的实际生产代码未因此改变。另 [较大原回归批次](regression-broad-interrupted/owned-hang-diagnosis.txt) 因测试长时间无结果，准确本轮原句柄/worker收尾、exit143，无完整结果，不计通过；不把它冒作全部回归。
- [首构建原失败](build-first-python39/output.txt)：本机 `/usr/bin/python3` 3.9 无 tarfile 安全 `filter` 接口，未产可运行包；用实际已安装的 Python3.11.9（支持原接口）、固定 pnpm10.27、Node22.23.1、Rust1.92.0 与原缓存 [完整同源打包](build-final/output.txt) exit0，六 native smoke 全绿；不修改锁、资源、源码或重用旧包冒新包。 [精确包校验](build-final/packaged-hashes.json)：asar `97dd4392…12dc`、main host `d23130c5…dd28`，与 DEV60 不同，旧真实供应商资格不得直接用于新主进程；native process/files原 SHA 相同。源码、工作区、暂存、实际打包源349项准确一致。

## 实际 App（guard-only 候选，不启动第二个业务 Host）

1. [原驱动红](actual-first-red/result.json) 是 inspector label 含空格，新的独立 App 已启动并准确落 epoch，驱动在取得目标身份前停止。前置无业务，原私有DB只读 [5类业务0与实际 epoch](actual-first-red/original-immutable-rows.json.txt)，原 PID23307、原gate/DB holder和原调试口 [已停止](actual-first-red/independent-release.txt)。不宣称原驱动完成、正常退出或原受理，保全原失败新开独立空根。
2. [修正驱动真实结果](actual-2/result.json)：两次同**本轮新物理根**的实际 packaged App（PID25287、25513；各独立真实 Darwin birth）、真实 WebContents 与六原生检查后的包。两次实际守门期间，仅使用单独生产 guard 函数在自己 fixture 进程尝试取得**同根所有权**（PID25433/25601）；均准确拒绝，未创建第二业务 App、未开业务DB、原 epoch/14类业务表计数不改变。第一个实际 App 正常退出后同物理 gate inode436170030 的 guard-only 候选 PID25510 实际获权并释放；第二个真实 App 正常启动同 gate、追加唯一新 epoch，原第一条逐字段不变，真实 UI 正常（[启动1](actual-2/actual-startup-1.png)、[启动2](actual-2/actual-startup-2.png)）。两次真实 App 均正常 code0/signal=null，0 renderer error。
3. [独立物理收尾](actual-2/independent-release.txt) 原两个 PID 与三个 guard-only 候选均 stopped，四监听无 holder；[独立闭库不可变核验](actual-2/independent-immutable.json) 两原准确 epoch，物理 gate/根相同、56水位、14业务与在途/供应商/密钥全0、完整性/外键 OK，WAL/SHM 无、只读前后哈希一致。没有真正模型、Native 业务、日常实例或真实用户数据。

**A063 继续部分，并非整条正式通过。** 业务所有权生命周期防护、旧schema安全更新、真实 App 同根守门正/负、原旧 owner 保护取得精确新证，原实际物理排空/原历史详DEV17/35/36a/37；原 A063 真实在途受管业务、准确旧 owner 与原恢复手动继续的完整联验仍需适用、已获权实际业务前置。该班修复重要底层风险，不增加通过数；不安装日常 App、不提交/推送/发布。[清单](manifest.json)。
