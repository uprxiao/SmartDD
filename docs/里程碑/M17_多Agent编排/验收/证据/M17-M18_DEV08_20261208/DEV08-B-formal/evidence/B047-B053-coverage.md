# B047-B053-coverage · DEV08-repair formal B independent U/I

- JSON `/private/tmp/willyou-bot-development.g3HVpS/DEV08-B-formal/evidence/B047-B053-coverage.json` SHA256 `fb0d8ae831bb414e9e6baf8fa636f16e21ef23210e39ba8c56aa47ab5b7e80c1`。
- 修正版244+19逐路径确证，旧红哈希不变。初 A445/447（二漏import红保留），repair A447/447。
- 本组 7 个正式ID，当前UI业务红 2 个（M18-B047, M18-B049）；实际执行 12 次，10绿/2红（含驱动/重复）、0 filtered；正式整条通过0。
- 测试全部正常退出，合成provider/authority/native rows不计E/S，真实模型/系统未操作。

| ID | U | I | 实际 | 尚未覆盖 |
|---|---|---|---|---|
| M18-B047 | FAIL | PARTIAL | 实际已完成的synthetic Work→真实artifact/evidence/quality+交付登记，受控authority校验实际source/digest/member及样例稳定内容，legal capture/原key重播/错误source、一次性/unknown/非许可拒绝。实际ProjectBots可以按原member打开V1正文、时间/来源kind；实测UI只显示 `来源：verified-work` 无原WorkRun、artifact revision/proof精确审阅入口（红）。实际生产构造BotMemoryService未提供authority，其capture/read明确fail-closed，未自动提炼。 | 真实自主工作提炼/分类，实际native权限/消费、来源可追溯UI及E均待。一次性拒绝源自明确synthetic classifier，非实际产品智能判别。 |
| M18-B048 | NOT_REQUIRED | PARTIAL | 真实同模板同名A/A2同项目，A3独立项目，三个不同 stable owner、真实SQLite/files存独立marker，P1 V1团队批准条目；实际scoped服务catalog+read仅本人及本项目团队获准条目，另外人员/跨项目及pending拒绝，四个owner内容对象准确。 | 真实原生各自新工作实际读取/注入entryId/digest及进程ACL/日志/外部模型隔离未证；本组synthetic actor授权callback、非真正系统进程或C3原生。需要E/S。 |
| M18-B049 | FAIL | PARTIAL | actual completed synthetic artifact/evidence→真实memory proposal，B审批前catalog为空，其他成员、无权lead拒绝；受控精确真实来源的synthetic lead审批，实际published receipt/approval verified-lead，B仅读团队V1精确，私有不露。真实UI显示共享建议、发布V1、正文、已共享/私有源V1，但只 `来源：shared-proposal`，没有负责人审批身份/授权/精确来源链（红）。 | production memory authority/负责人自主发布入口尚未接通；实际native B新Work注入和已核身份批准、完整来源审批可追溯 UI/E未证。 |
| M18-B050 | PASS | PARTIAL | 真实重要policy私有条目/提案，lead即synthetic authority允许也拒绝政策及非验证普通授权，另一成员审批普通建议拒绝，未批准前B无可消费；实际用户trusted scope明确UI点击精确V1发布，源approval:user，合法共享可读；合成凭据样式被真实服务拒绝、无新行。 | 真实新重要敏感语义自动分类/模型抛出候选/实权 vs synthetic actor、真实原生 C3及E待；不使用真实凭据。 |
| M18-B051 | PASS | PARTIAL | 真实已批准V1 current精确读取，修改V2后旧版拒绝新读取，V2 exact；停止后catalog与read无，原V1历史、批准数据及私有保留，重开实际DB。实际ProjectBots编辑V2、V1历史只读/不能保存，停止使用/重开历史及提示非永久擦除，UI实际调用无delete。 | 未证明旧真正native Work消费及新native注入；合成actor/历史引用不能代真实模型/旧会话。E待。 |
| M18-B052 | PASS | PARTIAL | 真两SQLite编辑器CAS、实际两个独立UI编辑同一V1 first-save V2 second explicit conflict。实际stage root写入、物化目标、事务commit三受控故障全部不推进active/object，原V1字节hash；unknown prepared重开仍不可读、未批proposal仍pending，搬实际项目根stable owner读取不变；真实abort的未登记linked对象在reopen后仍留，当前content service仅unsettled诊断，无已证明安全stage物理清理实现（缺）。 | 真实系统环境 stage清理/故障恢复与C5、正常重开App/S未验证；未清理unknown/未批或真实目录。需要补仅确证可清理边界。 |
| M18-B053 | NOT_REQUIRED | PARTIAL | 实际A模板升版只覆盖所选SOP、同stable instanceId，A/B真实独立记忆及旧读取保持；受控权限即时撤回使新catalog为空/read拒绝，B不变。真实独立私有合成Git仓库+第二worktree，基线tree/status完全不变，两个worktree没有记忆marker，内容root独立。 | 实际旧native Work注入/真实权限实时撤回、各driver受限进程和原任务/终端系统层未证；不称已发外部内容擦除，真实E/S仍需。 |

## 原始执行
- `/private/tmp/willyou-bot-development.g3HVpS/DEV08-B-formal/evidence/memory-service`: {'numTotalTests': 7, 'numPassedTests': 7, 'numFailedTests': 0, 'numPendingTests': 0, 'numTodoTests': 0}, stdout SHA `5847b02c004ca85a997b830233469391963b5d85f5ab88594a84fb14244a54a1`
- `/private/tmp/willyou-bot-development.g3HVpS/DEV08-B-formal/evidence/memory-ui`: {'numTotalTests': 5, 'numPassedTests': 3, 'numFailedTests': 2, 'numPendingTests': 0, 'numTodoTests': 0}, stdout SHA `312e9ecfec9370ba8189180f1340b56c8950199674dbe374eeb03954ec033694`

保留原始测试、报告、JSON日志与逐文件哈希；公共代码、Git、公共账和日常App未改。
