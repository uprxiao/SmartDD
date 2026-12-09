# DEV07 B020–B030 正式 U/I（本批私有冻结版）

- 完整 JSON：`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/B020-B030-coverage.json` SHA256 `0a3895e78d909031afb0bf3bff2fdd554841031e80433e4a246682207feda32e`；冻结237+19与运行前后独立复核。
- 11正式编号，当前7个原业务红：M18-B020, M18-B021, M18-B023, M18-B027, M18-B028, M18-B029, M18-B030；其他实际U/I绿或部分绿也不算整条 E。正式整条通过 0。
- 原18执行6绿/12红；目标复验6项4绿/2红（8 intentional filtered），有效计划B030另1红，原Task实际准备+封存另1绿。总26次实际测试执行11绿/15红含重复/夹具红；不是26条正式用例。
- 真正业务红：B020空群无普通消息输入，B021短目标无完整最终标准无法保存早期草案，B023原漂移终结原因丢失，B027拒绝计划诊断与成果门状态缺失，B028同详情内原M14时间线，B029任务详情历史选择，B030聚焦补充输入。
- 所有同版关联 A 原始日志与新私有测试完整证据附 JSON，流程前置 synthetic/native 边界逐条说明。

| ID | U | I | 实际 | 其余边界 |
|---|---|---|---|---|
| M18-B020 | FAIL | PARTIAL | 普通群问答/歧义/否定及新目标单次输入缺失（实际官方团队空群仅管理、新建和状态筛选，无 textbox/textarea）。显式完整表单创建W1/W2均通过实际 scoped IPC，两个 ID、同Team/group、自动聚焦与返回、重开列表准确，普通 Task/执行Run均0；实际服务直接写短草案可保留附件/未确认需求及重复原键。 | 不能发普通群消息，无法核研发经理真实接收/答复、独立实际原生会话、无需重复录入、侧栏遮蔽；E 真包/真实模型仍待。 |
| M18-B021 | FAIL | PARTIAL | 实际 UI短目标+合成PRD文件成功显示附件，但最终验收欄为空时保存失败（createDraft实际调用0，Work0），不能启动早期澄清；真实 SQLite 服务允许短草案及附件（摘要精确）/空criteria，但禁止未完成明确确认；生产准备无 authority 时明确 role-and-access blocked，实际 task/turn/Run/actor均0，无虚构。 | 实际先与 L 澄清，多轮 PM 委派/直接专业补问、产物与汇总确认稿、正式研发无越权等真实原生工作未实测；当前无接收输入/PM准备原生能力，不能把 fail-closed 记为完整 B021。 |
| M18-B022 | PASS | PARTIAL | 实际表单改 v1→v2、附件完全保留，历史旧稿可读但无确认按钮；实际旧版精确确认拒绝，当前确认重复返回同一记录，无二次确认；当前角色合成 actor 提交真实计划服务，实际 UI prepare 仍0 Run，accept 单次建唯一 WorkRun及封存节点，重复同 key 回原收据。历史双方文本可比较，未断言视觉 diff 功能。 | 正式真实 native plan生成、真实授权和执行/派发、实际完整 App E待；合成 readiness 不算原生预检通过。 |
| M18-B023 | FAIL | PARTIAL | 必要 Skill缺证明（控制夹具）实际预检拒绝无Run，界面具体显示原因；修复 fixture 后按旧拒绝receipt重验；准备中真实成员SOP改变，原接受确实终结 rejected/noRun，但仅 receipt.reason=preflight-blocked，原10项均 verified 继续显示，实际漂移原因未呈现（具体用户判据红）。实际接受完成后故意丢响应，原 key持久，UI查询同一key才清除，无重复 prepare/accept/Run。 | 需要实际原生 Skill加载/ACL/真实等待及 App E；当前漂移状态说明缺项。A同版实际计划方法摘要变化/原键与配置漂移等服务验证不能代 UI。 |
| M18-B024 | PASS | PASS_SYNTHETIC_READINESS | 草案经实际 UI取消历史保留/无Run，不可再次确认；actual prepared 撤回返回同一 rejected/withdrawn，须明确原拒绝收据再预检；在撤回入口受控先实际 accept 后 withdraw，返回同一已受理Run，重复撤回不改Run且唯一。另A同版两个真实SQLite连接次序分别验 accept/withdraw。 | 真正原生执行后的停止授权、安全收尾不属于本组合成竞争；E 的真实独立故障/未知回执及系统层待。 |
| M18-B025 | NOT_REQUIRED | PARTIAL | 真实原 Task ID、原用户输入、历史工具/答复条目及目录完整；实际 sourceTask 参数驱动的群入口预填原标题锁目录，保存/确认/切群/从sourceTask重开指向同Work，任务行仍1；新增实际 AgentTaskService/BotPreparationService 合成权限准入复用原Task一次 pending准备回合；以同一原 Task synthetic binding/turn 提交真实计划并原子接受唯一Run，同一Task原历史完全一致，不重复普通Task。 | 正式要求 I/E 中无需U；本组源路由 UI只是I辅证。真实原任务→团队入口按钮、原 native会话阅读/继续和所有权/侧栏、真实权限文字交互E待。 |
| M18-B026 | NOT_REQUIRED | PARTIAL | 真实计划服务对错误版本/环/成员诊断拒绝，保留原候选，无Run/no节点；合法两阶段依赖、明确可用成员、前置版本精确、原子accept后仅唯一WorkRun和封存节点；实际执行服务前置没完成/独立两维复核未终结时下游拒绝，通过并真实收尾后精确当前成果进入后续交接，实际SQLite delegate receipt/源 Task/子 attempt关联。 | L实际模型自行生成计划、不预写分工的真实目标、真正 native dispatch/工具/直接接力及授权/集成需E/实际原生；此处计划 fixture手写，synthetic authority与历史rows，不能当实际模型能力。 |
| M18-B027 | FAIL | PARTIAL | 实际四页签恰计划/任务/成员/成果，真实多阶段依赖，任务只显示这轮1个实际受理 fixture attempt不把两个未派节点当任务，同一冻结成员和实际成果精确MD/摘要，工作信息展开预算非第五tab。两个真实红：SQLite/rejected plan有实际诊断（self-dependency），群计划却显示“尚无实际负责人提交的计划”；真实产物 Gate NOT_EXECUTED（当前缺独立检查收据），成果tab仅文件/版本不显示该专业判决，更无作者自测/独立维度/QA/覆盖/原证据分账。 | 需要补真实被拒计划诊断投影、成果质量状态及详细原回执投影，再真App E实际任务/原生与门。层I服务可核但完整界面/API投影未满足。 |
| M18-B028 | FAIL | PARTIAL | 实际 scoped attempt/handoff API返回精确合同和输入版，真实UI展示原交接MD/TaskID、单次无历史选择，点击只读 M14 按钮正确回传原 taskId。实际 AgentStore 持有该 task/turn 的已存历史消息；同详情内 M14消息、工具及其顺序缺失（不是显示截断，根本只存在导航按钮），真实成果/复核在任务末也未完成。 | 必须实际同详情完整 M14时间线及顺序（BOT-24）；真实命令工具、Skills、耗时/文件、专业产物及 App E。现有历史合成非真实原生调用。 |
| M18-B029 | FAIL | PARTIAL | 真实 host 尝试/成果历史中，明确业务FAIL触发同原 childTask第二尝试/不同Turn、原V1与V2文件精确、旧版 current=false；实际M14存储74个合成历史项/分页20+20 无重复ID（未触发新运作）。UI实际把 one 的 attempt1、attempt2各列一个任务行；点击旧行直接展示尝试1，缺本次任务的默认最新/顶部历史执行选择、嵌入搜索/分页、冻结版本差。 | 需同一 task detail 的默认最新/仅多次历史选择及真实M14会话分页/搜索、原成果与审核关联；真实 native rework/实际长会话 E，合成历史不算。 |
| M18-B030 | FAIL | PARTIAL | 三独立实际已受理、有效封存计划 Work，合成 seed运行状态 running/waiting/needs-user；全部/进行中显示三项、需要你仅W3不含普通等待W2、切W1/W2与重开不改任何记录，真实UI展示当前已封存计划无指针错误。红：聚焦运行W1无补充输入/会话，无法实际发送绑定只此 Work；全群工作消息与真正聚焦模式未证。 | 真实运行/资源等待/用户决策事件及其他工作并行持续、实际补充消息作用域、全部与聚焦真实群时间线E。已另存有效计划夹具原红，初generic snapshot夹具结果仅投影预备。 |

## 原结果/复验

- next-work: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/next-work`, {'numTotalTests': 18, 'numPassedTests': 6, 'numFailedTests': 12, 'numPendingTests': 0, 'numTodoTests': 0}, stdout SHA `a4b4f0bfc24c61d060847dc2bd72087a8b451af6ef49fffa73d732d8fee78738`.
- next-work-driver-fixes: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/next-work-driver-fixes`, {'numTotalTests': 14, 'numPassedTests': 4, 'numFailedTests': 2, 'numPendingTests': 8, 'numTodoTests': 0}, stdout SHA `8c01c36dba43a1a7239f8cc0eef9d17cd3d1ae80e0f781046432a2c1e3146ebf`.
- valid-focus: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/valid-focus`, {'numTotalTests': 1, 'numPassedTests': 0, 'numFailedTests': 1, 'numPendingTests': 0, 'numTodoTests': 0}, stdout SHA `a0a74559dde84b0756b5fb7551423bbd905469d7e6e6b0dffc73e6739c62ea5e`.
- original-task-preparation: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/original-task-preparation`, {'numTotalTests': 1, 'numPassedTests': 1, 'numFailedTests': 0, 'numPendingTests': 0, 'numTodoTests': 0}, stdout SHA `a072322b02ba408fb0fa3be036e2a152ea798b59eb35dd72f10e1b9f5497539a`.

所有本批runner均正常退出；私有 SQLite/文件 fixture 按 afterEach释放，保留隔离日志与哈希。未运行真实 App、真实模型、外网/账号及系统操作，无共享代码或公共账写入。
