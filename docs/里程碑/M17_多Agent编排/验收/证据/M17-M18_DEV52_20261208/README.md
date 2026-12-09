# DEV52：M17-A067 父预算原子竞争与原实际终态再准入合同完成（2026-12-08）

按原 [A2.0 M17-A067](../../测试用例.md)、F8，业务组「宿主门禁、排队、预算」。本项仅 U/I，预算口径选实际可兑现的**宿主管理发行次数**，不将供应商费用或测例估算当真实账单；没有 S/E、两个原生执行器必须同时发行、硬金额正向的额外判据。保留 F8 原生产真实用量来源/原键要求。当前 DEV49 冻结 343 路径（324+19）私有/暂存/工作树逐字节相符；[源前核](fixture/source-precheck.json)／[后核](fixture/source-postcheck.json)，未改任何生产代码或重建包。

| 原步骤 | 原实际证据及当前补验 |
| --- | --- |
| 1–2. 两合法任务同时争有限父额度、核在途及原子授予 | [DEV09/11 原 F8 两 SQLite connection、预算原子与实际本地受控40/50](../M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json)。当前 DEV49 独立同父 Work、原不同成员 Task/原 M14 accepted turn、仅一个父位，领取前两条均实际接受，两原子请求一 true 一 false；[原未知复验](A067.json)真实服务/SQLite 查询 2 used + 1 reserved，第二原键 queued／无预算、无实际 Run；不由代用供应商制造账。另一独立三票同父当前有序夹具，2 used + 1 reserved，同事务只有一笔原预留，另外两项均无预算（下行具明）。 |
| 3. 拆子任务、换会话或局部高额度不能绕父 | 原 DEV09/11 [原预算实际结果](../M17-M18_DEV11_20261208/DEV09-A-next/budget-method/result.json) 同子新 accepted turn、第三角色与旧预算 CAS 均不得新增。当前独立原未知复验再次核原同键查询与 wake 无新预算，旧 CAS 提高拒，unknown 原计量保持 used=3、unknown=1（不记0、不释放或另发）。 |
| 4. 原终态后按可证实际用量重新判资格 | [当前实际闭环](A067-completion-recheck.json)：同父三条原 Task/turn/key；首票受控 pre-open TIMEOUT，真实 M14 原持久终态 `failed`、未 Run/native turn/started，原原件和安全 drain 全部核，唯一 canceled/not-issued 预留释放。两原已接受待领取中仅一个获得此位，另一个仍等待（不同稳定成员之间没有全局先后承诺）。唯一实际原 controlled M14 turn 真经 Host 服务正式发行、提交封存合成文档及确定性原检查，后端持久相同原 Run/turn 的 completed + 真实 M14 原终结 event 29、`issued-terminal` 并安全释放资源；管理次数仍为3/预留0，原第三待领取继续明确到限，0 原新预算、0 新 Run，原三个 key 及父配置原修订均保留。 |

本次两条唯一选中软件验证通过（[原未知重跑所在轮](fixture/vitest-first.json)及[最终现行完整正向](fixture/vitest-final.json)）。另两次新夹具断言失败保留：第一次错误地指定不同成员的后继领取必须是 B，实际另一合法待领取 C 已获得唯一份额（[原失败](fixture/vitest-first.json)、[独立闭库实况](fixture/first-readonly-diagnosis-private.json)），R33 公平次序在同稳定成员，不承诺不同成员间的全局预算先后，保留所有业务数量约束，按实际任一唯一合法原领取再核；第二次已经逐项核完已发行终态、预算和待领取拒，仅私有断言将返回 summary 的 `policy.policy.id` 错取 `policy.id`（[原失败](fixture/vitest-retest.json)、[闭库实况](fixture/second-readonly-diagnosis-private.json)），修正精确返回路径[原差异原因](fixture/fixture-final-adaptation.json)。未更改权威/准入/资格/预算/期望业务判据。四私有根闭库，无 WAL/SHM、无外部供应商、无真实原生进程／App；受控 adapter 的 native ID/事件严格不冒真实供应商。

正式真实提供者计量边界另有 [DEV36a 原物理工作](../M17-M18_DEV37_20261208/README.md)、[DEV41 真实 12/12 回合与原预算结算](../M17-M18_DEV41_20261208/README.md)；[六核心实际记账/准入/M14 源 SHA](accounting-source-continuity.json)跨 DEV36a→DEV40b→DEV49 完全一致，确认次数权威与真正原回执已在正式供应商真实运行。它们不是这次同父竞争的同时真实供应商发行；本次可证管理回合数、原安全终态/未知受控、真实 SQLite 准入，所有金额/token 均未知保留 null。

**原 A067 U/I 四步骤完成。** 全局并行负荷、真实供应商 token/金额与真实硬额另按其对应 A065/A066/A057 等原合同；不在这里冒充。新增整例只在[唯一联合正式执行账](../../执行与缺陷记录.md#a20-正式联合执行账)计数。[本轮白名单](manifest.json)，不归档闭库原 SQLite、HOME、凭据或供应商正文。
