# DEV67/DEV67a/DEV67b：M17-A060 原任务的明确继续与恢复闭合（2026-12-08）

原 [A2.0 A060](../../测试用例.md) F4 I/S 原未派发/已发未知/提交前故障窗口合同。本次在两轮完全独立隔离的实际 SQLite/M14/Host 服务及真实 worker 中，用已明确声明的私有本地受控无害文档线路核原回执、原预算、原队列和实际宿主退出/重开；没有新增真实外部供应商调用或原生工具作用。不重开已知未知真实任务，不换键、不代执行旧未知任务。

## 1. 原先实际失败及生产修复

[原 DEV60 真实红](initial/evidence/A060-original-red-immutable.json)、[原 runner 红](initial/vitest-successor.json)、[原闭库独立物理释放](initial/evidence/A060-red-release.json)。原受理的 delegation 被实际 startup queue 暂停，原当次可信 continue 真实落账、原 release/rearm 都可证，负责人正常开始，但已确证未发行的原子任务长期保持 accepted。根因是 M14 startup queue 暂停与显式 user stop 共用暂停状态；正常 kick 不会恢复 startup-only 已证未发行原项。原失败如实保留，关闭后不再打开。

DEV67 生产修复：拆分 startup-only pause，恢复仅当本次可信 local-user continue 的原 decision、真实现行 Work、最新实际原 rearm/release、原 Task/turn/input/sequence、原从未发行且当前仅一个合法原队列项、原预算确证 cancelled/not-issued 都精确成立才唤醒原项。普通任务、显式 stop、多 pending、通知、其它独立暂停、非现行决策或未知边界不被清空；无新 RPC、无新输入、无新预算/试次、仍进入现有普通调度及完整安全关。源变化见 [路径](DEV67-owned-paths.txt)、[冻结源码](DEV67-source-manifest.json) SHA `ff6938be…983a`、[overlay](DEV67-source-overlay.tar.gz) 和 [实际暂存](source-stage-verification.json)。[十个相关窄测](narrow/vitest.json) 通过（过滤的用例不计）。

## 2. 同原件正向独立复验与原合同闭合

- [新原 seed](retest/evidence/A060-original-seed.json) 与 [实际物理退出和 DB 核验](retest/evidence/A060-original-physical-release.json)：实际旧 worker 31110 确实终止、无原 DB/WAL/SHM holder；独立后继 32478 使用同一 SQLite device16777231/inode436194553。旧 runner 原 JSON/log 其业务1/1通过，但外围 zsh 保留 status 变量赋值错误、未捕获 runner exit 原值，不能称该 wrapper exit0；[独立说明](retest/vitest-seed-wrapper-observation.json)。后继实际通过1/1、exit0。
- [新真实服务](retest/evidence/A060-successor-positive.json)、[事件链](retest/evidence/A060-successor-event-chain.json)、[原账完整保存](retest/evidence/A060-successor-original-accounting-archive.json)：提前等1150ms不自发，来源不可信拒，实际本地授权后仅原 accepted child `9f08c41c…`、admission `d9f9e632…` 序3、原预算 `382945f6…`。原已证未发行预算 seq37→物理释放38→本次可信用户继续39→同原准入 rearm40→同原预算 rearm44→仅原 turn 真实宿主发行授权49→原终态归账53；旧 not-issued 原 receipt 和完整 usage 逐项保留，原 delegate、attempt、dispatch 各1，原通知/消费及最终真实本地交付 delivered。
- [实际独立闭库](retest/evidence/A060-successor-physical-release.json)、[原断言与全结果](retest/result-summary.json)，实际无在途 run/turn/admission/budget/unknown、原资源0，管理回合5/reserved0、无真实供应商/用户凭据/native 请求等计数0；同物理库 integrity/FK OK、原后继两 PID 均已停止、无 WAL/SHM/holder；工作区未发送新未知原任务。
- 原 [DEV27 三个真实宿主 SIGKILL 切点](../M17-M18_DEV27_20261208/README.md)、[DEV35 真已发未终态及原结果待核](../M17-M18_DEV35_20261208/README.md)、[DEV36/36a 实际原未知资源受控和重复重开不重发](../M17-M18_DEV36_20261208/README.md)、[DEV37 两次真实旧原未知 App 恢复](../M17-M18_DEV37_20261208/README.md) 仍以原精确数据和原边界成立。本轮补齐当前明确续接未发正向，不宣称新的真实外部模型发行或新 SIGKILL。

**A060 原 I/S 四步骤通过。** 旧真实切点、停止/恢复与新当前可信继续唯一原接续结合满足原未发/未知及物理安全判据。没有把原未知判成通过，也未将 I/S 之外的全部供应商原生权限/系统体验归为完成。

## 3. 当前冻结包与回归

- DEV67a 仅补 schema 56 的全表期望，相关 [432 passed/1 skip，0 fail](regression-broad/vitest.json)；Node 类型检查发现新**测试记录数组**未声明可选 turn 参数（[原诊断](types-first/node.txt)），DEV67b 精确改为 tuple 可选 turn，实际断言和值不变；无生产差异。[最终 Node/Web 类型](types-final/) 都0。误用独立 Node ABI127 对本机 Electron SQLite ABI146 的 [原红146项](test-abi-red/vitest.json) 是测试运行时不匹配，非业务断言结果；先真实 `select 1` 核 [Electron ABI146](test-abi-correct/abi.txt)，然后同整文件 [146/146](test-abi-correct/vitest.json) 绿。两个原失败均保留。
- [349 个输入 DEV67a](DEV67a-source-manifest.json) SHA `f65b97d4…d7`、[DEV67b](DEV67b-source-manifest.json) SHA `6a2f8909…12` 以及各 overlay 可重现，同 staged/work/build source 对照；DEV67b 仅测试代码且实际 ASAR 不含该测试文件，无生产变化，无另行重建必要。实际新 DEV67a [固定工具链构建](build/output.txt) exit0，六 native smoke 通过。包 [SHA](build/packaged-hashes.json) asar `b6e9bff3…8da`、main host `8d4d9b50…124`，与上个运行宿主不同；新原生实际资格须独立重新核，不继承之前批准的代码/包资格。
- [原初白名单](initial/evidence-whitelist.json)、[复验白名单](retest/evidence-whitelist.json) 和 [归档清单](manifest.json) 只收入明确合成且适用证据；日志以 .log.txt 保持原字节，私有完整数据库、凭据、HOME、应用包和历史未知数据未入库。未安装、未提交推送、未发布。
