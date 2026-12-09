# DEV13 A · 两次窄冻结独立 FIFO 验收与原红复验

## 结论
窄1 来源 manifest 89ec90b877bb22da3a538bb2f734cdc990a07812170bbfe26e1b37eb7dfe04cd，7 entries 校核仅叠加前6（按协调者指示不加载 index/App装配）；窄2 manifest 1aef66708c7757973ccee1851edf617fc6273830404fdc5c7764baba4ba3aa32，实际再叠加2生产文件。
**窄2 16/16 本地 U/I 绿、零新红；窄1 不受窄2 DDL影响的实际旧库迁移另1/1绿。** 本轮 formal 仍无新增完整PASS（真实 native/ACL/E/S未验）。窄1原 DEV12 两红先绿，随后独立发现在缺共同序位时共享物理队列遗漏两真红；窄2 完全相同输入/断言修复。窄1 3 次夹具红（2同群自动误发、1取证 column）原样保留。

## 两个真实产品缺陷的原样复验
- DEV12 同毫秒 group→Work / Work→group 原两红，fixture SHA e6e0e54771972b4f034beff769efd38e7405eb601b3e0f43ce01baa2ddc56fe1；窄1 & 窄2各2/2。晚者先申请实际 false，较早者 true；旧红仍保留。
- 窄1 同成员 group/work 任一共序位缺失，因 ready→inspect 先产生实际 shared-write partial queue，其他合法成员同根误阻。两原红 fixture SHA 7d5fd4444a066c361b57ab0c9b09a508a87f2ab4983c2f5a753cf93302029b0b；窄2 2/2（同员原状态 queued/no resource，他成员同根真实领取）。窄1原红证不修改。

## 新增／相关定向实际证据
- 窄2 12/12：同一 hidden carrier 两问同一毫秒，完整前问原 release 后只后问领取，同原 key不增序；时间回拨两控方向都按原接受 sequence；旧同稳定成员同/新显示版 3 Work及group 顺序1,2,3,4；缺 group/work sequence只该成员。原 R33 同槽与较早 unready 两回归；新增生产 M14 只读 peek 四例（同根俩Work、跨lane双向、不就绪物理 ordinary owner）。所有排队probe 不注册实际队列/预算，实际 claim 才登记。无实际ACL。
- 窄1 真实0052旧库→0053：两原生产副本（hash逐字等于 DEV12）建立3 Work+2群原队列（原release、未领取、时钟回拨及同时间）；实际 migration failure transaction 回滚保旧账；新0053保全部旧 rows/digest，5历史标记/同 lane 顺序，原 tie 不假作可逆真实；新行 actual-accepted 序追加，原键重复无新增，两次实际SQLite新连接迁移[]、FK clean。
- 夹具红：诊断 second group 实际被测试的普通自动pump 标 OPEN_FAILED；在测试挂受管 guard 及保留同载体 controlled binding后同原判据绿；迁移首跑仅SQL读取不存在 group_messages.sequence，按真实 rowid 修取证，原判据未改。保留所有失败栈。

## 原合同相关层
所有本组测试只覆盖实际本地 U/I 事务/主机和数据；受控 native/drain/ACL，不使用真实供应商或日常实例。完整 formal 未通过。

### M17-A048 · PARTIAL_LOCAL_U_I
- 正常真实 Work/普通群单稳定成员共槽；两个原同ms顺序，后来者先申请 actual false（前版 true），较早者 true。
- 时间回拨双方向，原sequence而非 created_at；同群同carrier同毫秒序位与幂等，旧成员 across 3 Work 及未来显示修订，顺序 [1,2,3,4]。
- 缺序时同员两lane不能领，无预算/真实物理队列，并且其他同共享根合法成员可领。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；实际活动峰值、完整真实成员模型/配置及 S 仍欠。
- 证据运行：narrow1/original-same-ms-replay, narrow2/original-same-ms-replay, narrow2/original-missing-shared-replay, narrow2/fifo-peek-regression

### M17-A050 · PARTIAL_LOCAL_U_I
- 实际 production M14 shared-write 同根先后队列，ready-order peek 不登记；较早资源候选实际 claim 才建队列，actual release 后较晚领。
- 另独立普通实际 DirectoryQueue owner active 令较早 Work unready，不误抢、不注册资源；受控无冲突的 group 可领，普通实际队列 release 后旧 Work 领。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；真实 O 物理进程、等价路径及完整 S 组合未验。
- 证据运行：narrow2/fifo-peek-regression, narrow2/original-missing-shared-replay

### M17-A054 · PARTIAL_LOCAL_U_I
- 两 lane 及同 Work lane 的真实 FIFO、较早 ready 和 unready 分开。真实 M14 原终态/实际队列安全 release 后成员槽才准下一候选；旧稳定成员不同显示 revision 不重置序。
- 同ms/clock rollback不造成晚者越序，也未为较先等待成员登记物理队列；旧真实业务 FAIL/rework 见 DEV12 独立原结果，本轮未重做整个链。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；F3 完整实际 A/B/另一W及原模型返工未验。
- 证据运行：narrow2/fifo-peek-regression, narrow2/original-same-ms-replay

### M17-A055 · PARTIAL_LOCAL_U_I
- 缺共同序位时 actual same member blocked，原两红的 shared-write partial queue 泄露修复；他成员同根现在真实 claim true。重复 probe 不进入 actual DirectoryQueue 或预算，先候选 ready→后候选阻塞，前候选不 ready→合法另一 lane 领取。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；实际原生 pre-run 失败/物理无作用和全部预算样例/S 未重新验证。
- 证据运行：narrow2/original-missing-shared-replay, narrow2/fifo-peek-regression

### M17-A060 · PARTIAL_LOCAL_U_I
- 真实共同顺序在 SQLite 持久保存；真实 0052→53 迁移实际原队列/Task/turn/事件行保留，旧同键重放及新序追加可核，原时钟回拨顺序不变。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本轮仅数据库 reopen/迁移与原键，不等于真实宿主崩溃恢复、物理 owner 或已发 unknown 重测。
- 证据运行：narrow1/legacy-migration-fixed

### M18-B041 · PARTIAL_LOCAL_U_I
- 与A048同一真实稳定成员共享队列：旧 Work/普通群，原 same-ms两向 repaired，全序和同群同carrier确认；旧成员不同显示 revision 不另计槽。两种缺序局部阻塞、他实际共享根成员正常领取。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；真实 UI/多成员实际活动/工作列表未验。
- 证据运行：narrow2/original-same-ms-replay, narrow2/original-missing-shared-replay, narrow2/fifo-peek-regression

### M18-B042 · PARTIAL_LOCAL_U_I
- 同实际稳定成员一槽，早序/物理资源probe只读，释放先任务才准后者；两跨lane shared queue 顺序正确，不就绪旧候选不占他成员或其他lane。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；正式 A/B 待审/返工与取消 W3 的 UI/真实模型全流程未重做。
- 证据运行：narrow2/fifo-peek-regression

### M18-B063 · PARTIAL_LOCAL_U_I
- 实际真实 0052 私有 SQLite（使用 exact DEV12 group/admission）3旧 Work+2旧 group；迁移事务 commit-failure rollback 原账/新表/trigger全回滚；迁移0053只1，旧数据聚合 hash 一致、FK clean，5 historical-migration rows 保持每lane原序，旧时间 tie不冒作新真实序。
- 实际原键重复不追加，新跨 lane acceptance 两行实际 source actual-accepted 后附；真实重新连接 scan/迁移[] 幂等、原序相同。
- 未证：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；旧正式应用/旧客户端完整保护、用户实际旧库备份、真实 App 重开未验；历史跨lane同ms精确先后只有迁移标识，不宣称能恢复不可证的真实先后。
- 证据运行：narrow1/legacy-migration-fixed

## 原运行
| 窄版/组 | 选中 | raw绿/红 | SHA-256 stdout |
|---|---:|---:|---|
| narrow1/original-same-ms-replay | 2 | 2/0 | 018b88c01b71afc7c66f6949a739bdaeff53fa6f810d92855f12a90a0f736842 |
| narrow1/additional-fifo | 8 | 7/1 | ffbfd52abb624f9f4cbc364923108d3c9b49fad94862e5ab9e0609868987e87a |
| narrow1/same-group-diagnostic | 1 | 0/1 | 8503e1084a727e6c665a1d9533aac7dd9fb46b998111db044714f92ceb73a4a1 |
| narrow1/same-group-fixed | 1 | 1/0 | 486f8d1496a6ff547021303efdbc348390a45bd183f133e38e9aa95a6197af3c |
| narrow1/missing-shared-order | 2 | 0/2 | f0921086776abcb8cf2249a095b0a03d11602480f8a52711bcb5b5b34378bb18 |
| narrow1/legacy-migration | 1 | 0/1 | 500e7ff8b69fe634f794dd0e9e8ef0631e553e2cd8982aa26060d8c8526d0f07 |
| narrow1/legacy-migration-fixed | 1 | 1/0 | 6a238ea0dc40801415e0fe4e40b4f9cf38333c756756bae2594aa2e265a902d2 |
| narrow2/original-missing-shared-replay | 2 | 2/0 | 4c5b3c24956b02fff43a8c87bfbf10fa4f7c634a0020c97874cc70ddce8cad71 |
| narrow2/original-same-ms-replay | 2 | 2/0 | 00341241d96a8d7d3a770d4ca663dad288c44dcdc06650fe29acc5b5e31d5dcb |
| narrow2/fifo-peek-regression | 12 | 12/0 | 65a3bc33770b27cab55030d12222f9fe0b0c93bfd873ed54b3058f2ff6a91644 |

- formal-dev13-a-fifo-results.json：原逐合同、原失败/复验、每组测试源、原运行JSON/日志哈希。
- source-post-check.json：81d55de5aa71296163b4f017be3b23bd2cd8df4d4b3362c343ac0127652be8a3，两冻结全部项及私有 source diff 精确核对；private test-only module copies 两旧文件原hash相同。
- actual-record-extracts.json：684115922c9c0a893e0ba3d32853c7fe0d51bedcb1305cd196cfac1d64831085。
- 全部独占 runner ChildProcess 已退出、SQLite/group订阅/fixture原根关清，无超时/强制结束；不访问真实App、模型/账号、外网、公共源码/账或其他进程。本组任务完成、资源释放。
