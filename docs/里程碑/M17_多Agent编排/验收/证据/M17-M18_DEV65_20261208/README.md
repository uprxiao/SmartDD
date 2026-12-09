# DEV65：M17-A055 联合准入及已证启动前失败后的实际释放（2026-12-08）

原 [A2.0 A055](../../测试用例.md) F4/F5/F8 的 U/I/S。独立私有生产 DEV60 冻结输入 `dbae7033…5009`，实际 M14/Host/SQLite/真实本地无害确定性文档，明确受控传输；本轮不启动 App、不发行真实外部模型、不执行原生工具或访问真实业务数据。不把受控 actor/native-source 当作供应商实绩。

- **原步骤1–2** [本轮实证](independent-I-S/evidence/A055-current-I-S.json)：原 W1 的宿主管理回合限2实际已到限，原 A 的唯一尝试仅为 prepared。真宿主拒绝原候选；原业务断言当场核 1准备、0子任务/dispatch、0额外预算/成员槽、原既有绑定与2次使用不变。另真实宿主 P2 无关工作正常领取、封存并原交付。原 raw 中 `countsAfter` 是后续合法动作完成后才序列化的报告字段，不是拒绝当时；[独立只读核验](independent-I-S/evidence/A055-immutable.json) 根据原断言和实际事件顺序分清，保留原件不改。
- **原步骤3–4** 可信本地控制明确仅修订 W1 管理回合2→3（不可信提额拒），原未领取的唯一 logical attempt 第一次真正宿主派发；macOS 固定私有无害、明确不存在的测试文件真实 `spawnSync` 结果 `ENOENT`、pid0、status/signal=null、stdout/stderr空、shell=false，实际没有程序启动或外部作用。受控 driver 将其映射到原 pre-open `EXITED`；真实 M14 原 failed、preparing Run 终结且无 PID、原 budget cancelled/not-issued、真实同原 receipt 原成员槽排空释放，通知精确归账，无额外重试。原同一个稳定成员随后在同 Team 的另一独立 Work 实际领取、文档封存及当版验证 PASS 并唯一交付；原失败和门不变。
- [原测试](independent-I-S/vitest.json) 1/1；[物理只读关闭后审计](independent-I-S/evidence/A055-immutable.json) 实际12个 turn（11 completed、1 failed）、12预算（11 settled、1确证未发行取消）、12原 admission released、三原消费结果、8历史 Run 终态。原本轮 worker 正常退出，闭库无 WAL/SHM/holder；风险/在途/凭据/供应商皆0，数据库始末摘要相同。[资源释放](independent-I-S/evidence/A055-process-release.json)。
- 继承 [DEV09 原 U/I 四步](../M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json)，[DEV13 原共同排序/联合准入](../M17-M18_DEV13_20261208/README.md) 及 [DEV36/36a 真旧宿主物理过程、独立原未知保留](../M17-M18_DEV36_20261208/README.md)。[源逐字节核对](independent-I-S/evidence/A055-source-continuity.json) 证明核心准入/排空函数及真实复验片段持续相同；受控真实启动前未发生的 S 判据，不冒供应商 SDK 本身的故障或真实业务收费。

**整条 A055 U/I/S 按原合同通过。** F4 明确允许预先声明的已证未发行启动失败注入；真实 OS 的无启动/无作用、实际宿主唯一原回执、物理旧未知保留和独立工作正向结合，满足原四步。没有另加真实三供应商故障/硬金额判据。不新增 E 声明；合法原失败保留、不重新启动原私有数据；[白名单](evidence-whitelist.json)、[归档清单](manifest.json)。
