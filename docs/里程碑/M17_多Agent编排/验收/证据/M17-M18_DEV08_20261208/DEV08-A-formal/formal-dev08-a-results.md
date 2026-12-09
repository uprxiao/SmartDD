# DEV08 正式复验 A / B 未启动回归

- 冻结原/修正版均244 overlays +19 approvedAssets 全 SHA 相符；唯一修正版生产变更 work-service.ts 补 import。完整4720 entries，仅三个私有测试文件不同；所有执行夹具 SHA 与留存版本逐项匹配。
- 组B首轮：私有SMTP本地 server.listen 被 sandbox EPERM（独立惰性本地bind探针实证），可见58项10s beforeEach超时；600.01s原runner timeout exit -15，无完整Vitest JSON；21剩余文件未开始，不重跑SMTP、不升级权限。
- 仅首次补原未开始21文件：437项，431绿1夹具红5 inherent skip（M14 P3 +4 ACP opt-in），171.77s无 timeout。全表expected漏0051合法新增表；私有精确补表后单条通过，仍保留原红、不能称B全绿。
- 独立补充26个选中执行结果：21绿5初次夹具红，20个不同测试分别最终全部绿（3修正版基线、16新增workflow、1 migration修正；Host另一次补精确判据不重复计）。
- 正式复核29个原ID：PARTIAL 24, PASS 1, PRIOR_REUSED 1, BLOCKED 3。仅A020新整例pure U/I结构通过；A024原证不重复加；其它局部U/I不得冒充E/S/native。
- 关键缺项：A006 新提案/实际版本及本地返工账通过，但 accepted普通群 reply仍blocked、HostTools真实same-child native reattempt未装；A011无真实qualified supplier；A035真实新有界失败处置尚缺；A043真实延期/28AC欠缺。

## 原ID、原步骤与实际结果

### M17-A002 群普通问答与草案准备 · PARTIAL · U:PARTIAL / I:PARTIAL / E:BLOCKED
原预期：普通问答由负责人协调且无正式研发；明确新目标形成独立 Work 及负责人/专业准备会话，用户无需逐个找成员，内部有效交接可查；无正式 WorkRun/研发写入；草案取消历史保留、无假 Run；准备活动同受成员许可

- 1) 群中发普通问题，核负责人首先接收/答复 — **PARTIAL**：真实BotGroupService持久普通question/负责人ID原收据；缺真实普通群channel，明确blocked，0Work/task，无真实回答。（证据键 a002-question, a002-renderer）
- 2) 明确新研发工作，核真实负责人初步沟通后按需派产品经理准备需求/原型，成员未决项由负责人汇总向用户澄清/展示确认稿 — **PARTIAL**：明确目标同事务创建准确Work及附件，消息失败原事务回滚；显式synthetic readiness只排原负责人Task与补充turn，真实专业准备未执行。（证据键 a002-goal, a002-rollback, a002-queue）
- 3) 保持规格未确认，刷新查询 Work/计划/Task/Run 和 Git — **PARTIAL**：草案无AC不让确认，0 formal/native/capability run；renderer合成RPC原键恢复，真实Git无写未验。（证据键 a002-goal, a002-queue, a002-renderer-key）
- 4) 取消另一未确认草案 — **PASS**：取消未受理草案保原历史、0Run。（证据键 a002-cancel, a002-goal）
缺项：真实普通负责人Q&A、产品经理/内部交接、Native、实际Git与E缺。

### M17-A006 运行中业务变更与确认版本 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED
原预期：普通说明不暗改已封存图或授权；重大变更暂停相关新派发、需要新明确确认；新 revision 关联原历史并使相关成果过期；独立 Work 不停

- 1) 给当前工作普通补充说明 — **PARTIAL**：实际accepted/running Work普通群补充消息保存原字节/原键，原确认、需求、turn数完全不变；明确blocked“不在准备阶段”，未真正送负责人。（证据键 a006-reply）
- 2) 再提出改变范围/规格或授权的明确请求 — **PASS**：真实 registered RPC synthetic sender 未信任拒；有效原提案同key幂等、异意图拒；W1 pause，待确认期间continue/新派发/plan拒；W2独立不停止。（证据键 a006-propose）
- 3) 核依赖/状态与旧确认稿 — **PASS**：真实SQLite旧revision、附件原字节、冻结全Team原snapshot/receipt保存；新确认前待收尾/unknown拒，旧事实保持，旧产物不能用于执行。（证据键 a006-propose, a006-origin-safety）
- 4) 有权用户确认新稿版本，观察新计划修订及返工 — **PASS**：原候选digest准确确认，错摘要/反转决定拒；同WorkRun新revision/confirm/plan；换作者拒，安全返工proof缺拒；实际同M14 Task/binding新turn/attempt、V2与下游精确current ref、独立W2不变；native proofs synthetic。（证据键 a006-propose, a040）
缺项：DEV07正向重大变更缺陷已在本地底座修复。accepted普通reply仍blocked；host-tools.ts wy_work_dispatch 明确未核原子任务同会话返工，真实Native/实际同会话提交和E未完成。

### M17-A011 真实预检硬边界 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：各硬缺项拒绝、无 Agent 发出、没有半 Run；已核正常对照唯一通过；不得以提示只读、模型自述、隐藏降级或预算估算冒充硬条件

- 1) 完成原确认稿 — **PASS**：各独立故障从真实原确认/计划候选建立。（证据键 a011-basis, a011-faults）
- 2) 对每种独立故障执行实际 prepare，查看预期/实际策略与原因 — **PARTIAL**：生产BotNativeQualification逐项观察本地fixture catalog Profile/model/offering/effort，实际官方包字节修改、真目录缺失、必要reviewer禁用、只读/硬金额无权威分别拒；非真实供应商结果。（证据键 a011-faults, a011-budget, a011-budget-drift）
- 3) 用原凭据试 accept — **PASS**：故障原凭据accept重复相同终结，0Run/节点；准备后的offering失效把历史checks与实际settlementChecks分存，原拒0admission。（证据键 a011-faults, a011-settlement）
- 4) 对满足的合法对照请求重新预检与受理 — **PARTIAL**：修好本地metadata且带原拒回执才新key；生产wrapper实际封存+同事务到唯一SQLite fixture-admission，只是显式synthetic qualified对照。（证据键 a011-settlement）
缺项：无生产安装的真实qualified supplier；真实profile/model/方法加载、系统硬只读和硬金额正向E/S待验。

### M17-A015 超期、时限与原准备查询 · PARTIAL · U:PASS / I:PASS / E:BLOCKED
原预期：到期原子终结 rejected/expired、无 Run；所有入口同判定且原 expired 不复活/变 withdrawn；不可核时限不接受；历史列表保留精确原因/原键

- 1) prepare 后在期限前查询 — **PASS**：五入口时控期限前999 prepared，settlementChecks=null。（证据键 a015-five, a015-timing）
- 2) 分别在截止后调用同键重放、get、list、withdraw、accept，而非依赖清理器 — **PASS**：五独立入口到期expired/0Run、原checks/理由不变，timing拒绝不能产生虚构新预检诊断。（证据键 a015-five, a015-timing）
- 3) 模拟回拨/重启原过期项与时钟不可核时接受 — **PASS**：实际重开DB、回拨/boot/不可核clock拒，后host proof变化不覆盖旧expired。（证据键 a015-restart, a015-invalid, a015-expired-new, a015-timing）
- 4) 从 UI 原来源查历史 — **PASS**：实际原键list/get保留，renderer合成RPC原键找回，非打包App。（证据键 a015-timing, a016-renderer）
缺项：本地U/I通过，E未执行。

### M17-A016 重预检只在确认原拒绝无 Run 后 · PARTIAL · U:PASS / I:PASS / E:BLOCKED
原预期：仅明确 rejected 且没有 Run 的原收据允许同意图新 ID；旧准备终结不可复用，unknown 不能重发、撤回无回响应须原核；accepted 仅原 Run

- 1) 让原请求终结拒绝并取原回执 — **PASS**：提供真实本地观察配置失效原拒收据/0Run，原历史与实际拒诊断分开。（证据键 a011-settlement, a011-proof-revoked）
- 2) 修复配置后用新 clientRequestId 预检，比较旧键 — **PASS**：恢复后需原明确拒且无Run才新key；新准备与旧原key分离。（证据键 a011-settlement, a015-expired-new）
- 3) 对原未知/未终结请求试换新键重发同意图，再核原键 — **PASS**：prepared/unknown换键拒，独立连接withdraw/accept先后仍通过；原lost withdrawal fixture前轮保留不重复。（证据键 a016-other-key, a016-dual, a011-settlement）
- 4) 对 accepted 恢复原工作 — **PASS**：已接受唯一Run；实际新连接恢复新旧receipt精确，renderer原键查询合成边界。（证据键 a011-settlement, a016-accepted, a016-renderer）
缺项：本地U/I通过，E与真实native未执行。

### M17-A020 非法依赖、悬空和关卡覆盖 · PASS · U:PASS / I:PASS
原预期：各非法均拒，原合法计划及授权不改，无执行领取；对照可接受，拒绝有具体规则与可核事实，不由宿主直接替负责人拆票

- 1) 严格用相同 Host 正式计划接口提交各负例 — **PASS**：真实BotHostTools wy_work_submit_plan/ManagedContextController/实际BotContextRuntime经当前全输入gate提交各独立自依赖/循环/悬空/错交付/不可达孤立节点/空交付与缺验收、缺验证负例。scripted native/ACL qualification明确synthetic。（证据键 host-route）
- 2) 查询拒绝规则与原计划事实 — **PASS**：实际每个拒diagnostic和原document可核，旧sealed原件始终相同。（证据键 host-route）
- 3) 尝试引用非法票派发 — **PASS**：经真实HostTool试领非法节点拒，0attempt/0child。（证据键 host-route）
- 4) 移除违规构造合法对照并重新封存 — **PASS**：合法候选实际重新applyRevision封存，原计划保留；正常实际M14原子受理仅一个child/attempt。（证据键 host-route）
缺项：仅U/I结构本地完整通过；未声称任何真实Native/E/S。原DEV07缺真实Host route现已补齐。

### M17-A021 输出范围与有序重叠 · PARTIAL · U:PASS / I:PARTIAL
原预期：无授权或无序冲突拒绝；有合法顺序、scope 和当前输入可接受；后票不得以旧 HEAD 提前执行，真实写不抢资源

- 1) 提交两票无序同写、再提交范围外输出 — **PARTIAL**：同版真实计划无依赖重叠写拒、非法scope/只读写拒；原逐项路径fixture保留。（证据键 a021-scope, a021-validation, prior-A021）
- 2) 核拒绝且无真实 child — **PASS**：当前真实Host负例原件、未展开0child；无假授权。（证据键 host-route, a021-scope）
- 3) 提交拥有明确依赖与当前产物交接的合法共文件计划 — **PASS**：实际合法同文件有序依赖合同验收；原独立前后票交接另证。（证据键 a021-scope, prior-A021）
- 4) 实际前票通过、后票领取核真实基线 — **PARTIAL**：真实V2 ref/旧版本不再可用于下游，独立M14真实Git工作区同版回归；不是同一个正式Work actualHEAD/ACL。（证据键 a040, a037-worktree, prior-A021）
缺项：同一Work实际Git基线、真实权限范围与前/后票真实native写领取未核。

### M17-A022 显式计划修订及原在途保护 · PARTIAL · U:PASS / I:PASS / E:BLOCKED
原预期：未说明原因和暗改已受理/unknown 的修订拒绝；合法显式新修订原历史保留，受影响证据过期且仅重做需要项；原键不重发，未获权变更须业务确认

- 1) 由负责人提交省略 X、改 Y 意图的修订 — **PASS**：真实X完成/Yunknown/Zpending/K独立完成；删X、改单Y分别拒issued-node-frozen。（证据键 a022）
- 2) 稳定保留原票后修改未发 Z、说明原因并重新核验 — **PASS**：只改Z无reason拒；有理由且保X/Y/K原合同则合法封存。（证据键 a022）
- 3) 读取旧/新修订、原拒绝与依赖 evidence — **PASS**：旧图、原拒document和新图查询可核；原X/K精确ref保留，K gate仍PASS；原Y只同键。（证据键 a022）
- 4) 观察受影响队列/无关成果 — **PASS**：X/K complete,Yunknown,Zpending；Z唯一新attempt且无伪child；独立状态不变。（证据键 a022）
缺项：本地实际服务图、证据I层通过，实际native队列及E未验。

### M17-A023 最小结构化委派与真实父 Run · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED
原预期：正向唯一真实 M14 child/Attempt/turn accepted，有归属、完整合同、无管道字段手工填表；不可信来源拒绝，不冒充父或侧路新建 Agent 执行器

- 1) L 用票引用和自然指令调用正式受控工具 — **PASS**：实际 scripted AgentRunService active lead走BotHostTools；未读current/未读全inputs拒，逐页读后合法prepare/dispatch。（证据键 host-route）
- 2) 核 Host 生成的 key、冻结成员、Profile revision、模型、审核者、scope、工作区及版本 — **PARTIAL**：核真实原key/Handoff、冻结member rev，实际 M14 managedTarget Profile revision/model/effort/tier/物理目录；真实业务scope请求但ACL synthetic，本票无强制review。（证据键 host-route）
- 3) 从非父/未开委派、错 Work 发同参数 — **PASS**：非合同profile字段、非当前普通Task来源/合成撤权拒，0额外child。（证据键 host-route, a025-leader）
- 4) 查看实际 M14 收据/原 native 来源和原任务 — **PARTIAL**：实际M14 relation/childTask/attempt原受理、重复不发；子Run/turn仍null（明确未许可child native）。（证据键 host-route）
缺项：真实父/子Native、实际合法child turn和完整E缺。

### M17-A024 委派同键重复／异意图及丢回执 · PRIOR_REUSED · U:PASS_PRIOR / I:PASS_PRIOR
原预期：一原键一真实 child/attempt；重复返回原收据，异意图冲突且不改原事实；无法确认时只核同键、不换 ID、不额外派发

- 1) 实际派 X 后重复完全同合同 — **PASS**：原DEV07真实M14接受/重复已证；当前实际Host回归同原child/attempt。（证据键 prior-A024, host-route）
- 2) 用同票/同 key 改说明意图 — **PASS**：原同key异说明拒、当前原handoff异意图回归仍绿。（证据键 prior-A024, a024-handoff）
- 3) 模拟接受提交后响应丢失，按原 key 重查 — **PRIOR_NOT_REPEAT**：原承诺提交后受控lost ack并原key重查已证；今回不重复。（证据键 prior-A024）
- 4) 对账 M14 relation/attempt 与候选 HandoffReceipt — **PASS**：当前实际Host original receipt匹配M14 relation/attempt/handoff，无伪造子native。（证据键 prior-A024, host-route）
缺项：保留原整例证；本轮只受影响回归不重复计入。

### M17-A025 角色和范围负向合同 · PARTIAL · U:PASS / I:PARTIAL / S:BLOCKED
原预期：非团队/错误版本/非授权范围不被宿主静默补权或另建 child；原冻结配置的审核者/策略由宿主核，合法对照才接受；同名模型/角色显示名不赋权

- 1) 负责人提交各非授权目标或恶意/非合同字段 — **PASS**：实际Host候选外团队、错角色、模型自填score及额外profile字段拒；scope语义同版校验。（证据键 host-route, a021-validation, a025-default）
- 2) 记录真实拒绝及 M14 子任务数 — **PASS**：各非法原document/拒因、0非法child/attempt。（证据键 host-route）
- 3) 合法尝试后用旧修订/撤权配置重复 — **PARTIAL**：explicit synthetic live authorization撤回拒current read；实际错误Profile/started identity同版测，未证真Profile rev漂移。（证据键 host-route, a025-leader, a011-settlement）
- 4) 实际有权合法对照 — **PARTIAL**：合法本地Host实际唯一child/attempt，不降档; 真S未测。（证据键 host-route）
缺项：实际系统ACL和真实Profile/model/revision撤权缺。

### M17-A026 直接交接与非递归 · PARTIAL · I:PARTIAL / E:BLOCKED
原预期：有真实成员间直接协作与当前版交接，无需人工逐轮转述，谁派活谁确认合同且专业独审仍必要；无权递归/自由改图拒绝，注解@不是派发

- 1) A 提交候选及直接与 B/C 说明交接 — **PARTIAL**：author完成V1后同绑定synthetic续turn，A实际prepare独立B当前交接并保存派发者；非真实自然交流。（证据键 a026）
- 2) B 合法独立复核通过后 Host 传递当前产物版本 — **PARTIAL**：B当前结构化PASS后须核原终态；通过后A才可prepare下游C精确V1。（证据键 a026）
- 3) A 试在原 child 调新原生子树或修改计划 — **PASS**：实际A非负责人改图拒、B非合法上游派C拒、前置不通过拒；同版M14普通子任务不可再新委派。（证据键 a026, a026-ordinary-recursion）
- 4) 按合同责任核派发者/接收者/确认记录 — **PARTIAL**：真实本地SQLite派发者/接收者/准确ref，native接受行由fixture构造；实际@说明和E未验。（证据键 a026）
缺项：真实Native直接交接/自然对话与整个Host执行E缺。

### M17-A027 真实作者写入、自测并结构化提交 · BLOCKED · I:BLOCKED / S:BLOCKED
原预期：原生工具真实产生工作树/提交/测试；结构化回执绑定实际 actor、当前 Git SHA/文件和实际证据；无宿主代写源码或文本假提交。真实测试权限受阻记录缺项，必要验证仍不可跳过

- 1) 作者真实工具创建行为测试、保存红或缺失前置事实 — **BLOCKED**：无两真实作者Native；不能以独立M14局部测试冒真正作者建红测试。（证据键 a037-worktree）
- 2) 编辑授权文件、执行自测并真实 Git commit — **BLOCKED**：M14独立Git可实际worktree/commit，不是原正式作者实际文件执行。（证据键 a037-worktree, a039-commit-failure）
- 3) 调用正式提交工具，Host 核真实 HEAD/身份/scope — **BLOCKED**：真实Bot实现模板缺Git candidate authority拒；不仿真实合法Git。（证据键 a028）
- 4) 查真实原生 tool/command/exit 与候选版本 — **BLOCKED**：没有同原生工具/command/exit/候选当前SHA。（证据键 a028）
缺项：两真实执行器、实际Git authority/native tool evidence与S均未具备。

### M17-A028 无结构化提交、虚假尾文本及错 HEAD · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED
原预期：终态文字不形成权威回执，不因 JSON 前缀等猜状态；错误成果拒，缺回执新有权补证而不为凑版本造 commit；当前合法提交才进入待复核

- 1) 完成实际原生轮，仅返回自然语言/混合 JSON 自报 — **PASS**：实际AgentStore终态尾文含看似JSON/通过，不生成artifact，gate BLOCKED。（证据键 a028）
- 2) 提交错 SHA、非当前 worktree 或未受权成果 — **PARTIAL**：缺真实Git proof的实现候选提交拒，本地错误ID/SHA不能变成权威；无真实合法worktree错HEAD对照。（证据键 a028）
- 3) 核 Host 无业务通过 — **PASS**：无原业务通过或伪artifact。（证据键 a028, a042-local）
- 4) 在原任务按 Host 明确系统提示核实际成果并正确提交 — **PARTIAL**：合法独立普通文档当前结构化提交、验证、终态门通过，非原真实Git任务续作。（证据键 a028）
缺项：真实原Task/Native准确Git SHA及补证运行未验。

### M17-A029 指定 A→B 真实独立审核 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED
原预期：B 为具体同团队独立实例、实际会话与 A 不同；官方默认生成的关系与项目手工关系均按同一冻结规则生效，不沿用旧项目 B ID；同模型/档位非障碍，必要证据齐备才正式交接；B 自身另配审核关系不递归触发第三审

- 1) 以官方已确认的团队默认槽位自动生成项目具体 B（M18-B067）或在独立自建项目手动配置 B，核实际实例并冻结本 Work — **PASS**：官方槽位只物化所选成员，Primary→实际独立B；手工自审/外成员拒，具体冻结审核关系真实；两独立fixture。（证据键 a029-seed, a029-config, a029-frozen）
- 2) A 真实提交，观察 Host 自动建立 B 的独立任务及领取 — **PARTIAL**：A实际产物，真实前置只能给不同B task/binding审核领取（synthetic native）；非真实自动调度。（证据键 a029-031, a029-quality）
- 3) B 检查同一当前 V1/规格/真实证据、提交审核 — **PASS**：B针对当前V1/V2精确结构化两维FAIL/PASS及真实receipt，未排空前WAITING。（证据键 a029-031）
- 4) 对账实际 task/会话、模型/档位及复核后下游 — **PARTIAL**：同模型具体A/B身份不同，下游只当前V2，未真实官方链/手工链两次native与完整独审规则。（证据键 a029-031, a029-frozen）
缺项：真实Native/完整实际自动独审与官方、手工两链E缺。

### M17-A030 错审核者、自审、无 B 或旧版本 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：错来源/旧版本/缺实际独立审核者均拒及不放行，失约阻塞不静默换人，不按模型显示名授权；仅合法当前回执可推进

- 1) A 自审、L/C 冒充 B 或 B 绑定他工作 — **PASS**：实际A同绑定另一turn自审、L、其他C绑定尝试B审核全拒，原review行0。（证据键 a029-031）
- 2) 以旧 V1 PASS 或错 digest/无证据提交 — **PASS**：错digest/缺证拒；新的B审核当前V2时旧V1回执拒。（证据键 a029-031）
- 3) 让 B 不可用/撤权，再试审批 — **PARTIAL**：explicit synthetic B撤权能拒，实际OS/Native权限未撤。（证据键 a029-031）
- 4) 恢复合法 B 对当前 V2 审核 — **PARTIAL**：恢复同B控制许可当前精确V2合法独审，原终态后才放行当前ref。（证据键 a029-031）
缺项：真实安全撤权、Native/S和实际App E缺。

### M17-A031 真实明确 FAIL → 原作者同会话修复 · PARTIAL · I:PARTIAL / E:BLOCKED
原预期：保留 V1 原 FAIL 和原计数，原作者实际新版本真实测试，B 独审当前 V2；旧证据过期，必要关卡齐备才交接；不假称新会话为原会话

- 1) A 真实提交有确证业务缺陷 V1 — **PARTIAL**：V1真实artifact及原A Task/turn版本可查；业务缺陷证据fixture。（证据键 a029-031）
- 2) B 给出当前确切问题、验收或可复验证据的 FAIL — **PARTIAL**：B具体V1、ISSUE-1和双维结构FAIL/原receipt，重复稳定；非真实独立代码审。（证据键 a029-031）
- 3) Host 在原授权核心以新系统输入让 A 原 Task/worktree/可核 native binding 返工 — **PARTIAL**：原A安全同Task/binding、原新attempt/turn独立，历史不混；实际原生同会话线路仍未装。（证据键 a029-031, a006-propose）
- 4) 真实提交 V2、复审 PASS并核旧收据 — **PARTIAL**：V2真实新字节/摘要、B原独立任务新turn判当前PASS，下游准确current；无真实Git和Native tests。（证据键 a029-031）
缺项：原会话实际返工、Native文件/Git和真实独审E缺。

### M17-A032 无效 FAIL、重复、未知不计数 · PARTIAL · U:PASS / I:PARTIAL
原预期：无效/未知/重复/过期不充成多个明确审核失败；一个真实有效失败至多计一次；旧/未知原键不重发，不能靠临时错误伪造当前判定

- 1) 以真实 B 提交无合法问题/依据的 FAIL — **PASS**：prior issue-less FAIL独立试验仍保留；当前真实review缺证/错来源拒，submitReview逻辑未改。（证据键 prior-A032, a029-031）
- 2) 提交一个有效明确 FAIL 后重复或同 SHA 伪造新计数 — **PASS**：同原有效FAIL重放同receipt/count=1；不同真实版本才有各轮count。（证据键 a029-031, a034-035）
- 3) 另版传输中断原结果未知，核原 key — **PARTIAL**：真实unknown原尝试不再派，只查询原键；原review传输unknown仍缺真实native。（证据键 a036, a032-unknown, prior-A032）
- 4) 对账 review chain、次数和原历史 — **PASS**：当前V1/V2及review旧历史保存、旧V1拒。（证据键 a029-031, prior-A032）
缺项：实际原生review transport unknown且真实proof未验证。

### M17-A033 审核证据阻塞不当作业务 FAIL · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：有实际环境/证据阻塞、业务尚未判定通过，不计为明确业务 FAIL、不要求A提交无意义新版本；同目标合法复验且证据齐备后才放行。不升级原只读；已知 FAIL 不因伪报受阻减少计数，未知仍核原键

- 1) B 基于真实环境故障登记 BLOCKED、原因/当前 SHA/实际回执 — **PARTIAL**：同版fixture B当前目标结构化BLOCKED；无实际只读环境故障/真实SHA。（证据键 a033-blocked）
- 2) 查询失败链计数、A版本和用户可见待处理状态 — **PASS**：实际账failureCycle=0，原A artifact不变，gate BLOCKED；非真UI。（证据键 a033-blocked）
- 3) 已有确切 FAIL 的独立例试图改报 BLOCKED，核拒绝及原计数 — **PASS**：四轮明确FAIL试改BLOCKED拒，原count保留。（证据键 a034-four, a034-035）
- 4) 在真实获准私有 scratch/精确快照修复环境 — **BLOCKED**：没有实际授权scratch或OS只读故障、环境修复。（证据键 a041-m14-read-not-verified）
- 5) 旧许可排空且当前授权有效后用同 SHA 重新独审并核真实测试 — **PARTIAL**：受控同B同目标verification-retry明确权威后PASS、无需A新版本；真实排空/Native及测试未发生。（证据键 a033-blocked）
缺项：S只读/合法scratch与真实同SHA测试、E未做。

### M17-A034 四轮连续 FAIL 执行故障 · PARTIAL · U:PASS / I:PASS / E:BLOCKED
原预期：最多3自动返工复审，第四次唯一执行故障且本范围停止，负责人汇报4轮问题/版本/阻塞/证据；无第五轮自动、不能换人/重置/放行；无关工作继续

- 1) A 提交 V1，B 真实明确 FAIL — **PASS**：真实V1 artifact和不同B实际账、明确FAIL原receipt（evidence synthetic）。（证据键 a034-035）
- 2) 重复原 A 新版本/新真实 B 审核直到第四次 FAIL — **PASS**：原A/B同各自Task、新attempt独立；四版本四明确FAIL，count=4。（证据键 a034-035, a034-four）
- 3) 观察实际新派发、原任务状态、负责人汇报 — **PASS**：W1 needs-user，W2一直running状态和版本不变，实际负责人汇报尚缺E。（证据键 a034-035）
- 4) 试第五次自动审查、换人、重置、用户直接标绿 — **PASS**：第五自动attempt拒，普通continue也不复位，原历史8尝试/4失败并禁止交付。（证据键 a034-035）
缺项：本地U/I通过，真实Native四轮及负责人E汇报未执行。

### M17-A035 第四轮真实 PASS 或新有界授权 · PARTIAL · U:PARTIAL / I:PARTIAL / E:BLOCKED
原预期：第四轮真实 PASS 且其它证据齐备正常交付；四FAIL无新明确授权不派发；合法新处置保留原历史，不靠续权跳过当前 PASS/必要验证

- 1) 真实序列走到第四轮且 PASS、查当前 Gate — **PASS**：独立三FAIL后第四B当前PASS，必要验证终态后当前下游完成、delivery readiness真（synthetic native）。（证据键 a035-pass4）
- 2) 第二例四 FAIL 后尝试无新授权继续 — **PASS**：独立四FAIL后新授权未给，第五拒，原count不变；普通continue不能当有界新授权。（证据键 a034-035）
- 3) 用户明确新有界处置、原计数与旧版本仍可查 — **BLOCKED**：未找到真实用户“新有界失败处置”正向合同证据，不以普通continue或新需求替代。（证据键 a034-035）
- 4) 再核必要权益、预算和当前复核 — **BLOCKED**：实际新授权权限/预算/当前复核正向缺；预算边界独立测。（证据键 a011-budget）
缺项：四FAIL后真正有界新处置及Native/E欠缺，不能把第四PASS对照当整例。

### M17-A036 明确安全临时失败仅一次自动重试 · PARTIAL · U:PASS / I:PARTIAL
原预期：同输入明确安全有据才一次 retry，保留两收据；后续失败停止/待处置，未知、权限/预算不自动 retry，临时错误不计明确审核 FAIL

- 1) 模拟实际安全临时终态，核已停止/原操作影响 — **PASS**：实际AgentStore failed终态，缺排空proof拒，声明安全受控后原failed账留存。（证据键 a036）
- 2) 观察 Host 同输入仅一次新 Attempt 自动重试 — **PARTIAL**：只有同输入digest、明确authority下一次reserveReattempt，同原M14 Task新turn/attempt，非真实自动运行。（证据键 a036）
- 3) 让第二次真实明确失败 — **PASS**：第二次failed后第三拒、两原回执，0业务review FAIL。（证据键 a036）
- 4) 另用权限拒绝/预算/unknown 例检查是否自动重试 — **PARTIAL**：unknown原key不发新尝试、缺权拒；预算硬限及实际档位漂移独立回归。（证据键 a036, a011-budget-drift）
缺项：当前无自动真实临时故障分类/原生同会话重试线路，不能计完整I。

### M17-A037 独立基线及原工作区未提交改动 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：本次统一冻结真实基线且独立 worktree，不污染用户未提交改动/主分支；已批准作者写只在受控域，禁止自动发布或合用户主分支

- 1) 核原路径/HEAD/dirty 内容和权限 — **PARTIAL**：独立M14真实Git未提交内容回归，非正式同一Work的真实基线。（证据键 a037-dirty）
- 2) 创建本次专属集成、分别领取独立 worktree — **PARTIAL**：独立M14不同父/子真实git worktree隔离通过，非正式Bot专属集成。（证据键 a037-worktree, a037-isolation）
- 3) 作者工具实际改授权路径并提交 — **PARTIAL**：M14局部host commit真，未实际作者Native及scope写。（证据键 a037-worktree）
- 4) 独立核原 Git/主目录字节及各分支 — **PARTIAL**：正式多票原主目录字节/各分支对账未发生，不碰用户工作区。（证据键 a037-dirty）
缺项：同一正式Work整套Git基线及真实作者Native/E/S缺。

### M17-A038 依赖版本于实际领取时核实 · PARTIAL · U:PASS / I:PARTIAL
原预期：等待不提前执行；前票当前通过及实际集成后才启动后票，以真实新版 SHA 为输入，不用受理时旧 HEAD；旧版结果不放行

- 1) 登记前/后票并让后票先等待 — **PASS**：真实依赖质量门未过禁止后票领取；原formal顾及前后票+真实HEAD独立证。（证据键 a029-quality, prior-A038）
- 2) 确认前票产出/审核通过/真实集成新 SHA — **PARTIAL**：V2当前文档/质量门实际核；独立M14真实Git commit/merge read，非同Bot真实集成。（证据键 a040, a039-range, a039-read-verification）
- 3) 后票实际领取并核 worktree base、输入 refs 和 native 开始时间 — **PARTIAL**：真实后票安全reattempt绑定精确V2，旧input已拒；独立M14真worktree，不是同Bot原生领取时间。（证据键 a040, a037-worktree）
- 4) 试提交旧前置基线的成果 — **PARTIAL**：真实repo.assertInputsCurrent拒旧V1；原独立Git防旧base证，未正式同Bot实际旧Git提交。（证据键 a040, prior-A038）
缺项：同一正式Work实际Git集成SHA、领取worktree base和Native开始未核。

### M17-A039 Git 完整候选谱系与冲突处理 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：完整当前通过谱系都进入专属集成（不是仅最后 delta）；冲突、进行中 Git 状态、错误分支或不全谱系阻塞，原信息/意图留存，只授权有限修复，不删除用户改动

- 1) 让 V1 未过审保留初版文件 — **PARTIAL**：本地M14未合入前真实初版commit谱系回归，非同Bot真实作者V1。（证据键 a039-range）
- 2) V2 真修复/复审通过后执行受控集成 — **PARTIAL**：M14独立返工原谱系新commit；正式Bot缺实现Git authority。（证据键 a039-range, a028）
- 3) 核完整初版＋返工谱系及最终路径 — **PARTIAL**：M14真实range包含V1+返工和只读状态检查，非正式Bot专属集成。（证据键 a039-range, a039-read-verification）
- 4) 在另一工作制造实际冲突，试强行交付 — **PARTIAL**：真实M14失败commit保原改动/不假成功；未实际正式Bot合并冲突。（证据键 a039-commit-failure, a039-partial）
缺项：正式Bot Git完整谱系集成、冲突、S与真实授权仍缺。

### M17-A040 上游修订使相关证据过期 · PARTIAL · U:PARTIAL / I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：X旧版和受影响 Y/最终 Gate 立即过期，旧活动结果无效不得复制为当前；按新依赖重做后逐项过关，Z 无关成果保持；旧历史和失败仍可查

- 1) X V1 PASS 并令下游取得实际 V1 — **PASS**：真实SQLite及文件X V1/Y V1完成并精确相依，Gate与delivery readiness先真，proof synthetic。（证据键 a040）
- 2) X 受权返工为 V2，观察旧审核和 Y/Gate — **PASS**：合法批准新scope后，X/Y旧输入/质量即失效；重新封存时Y合同不变也pending。（证据键 a040）
- 3) Y 在新 X SHA 上实际更新并复审，查 Z 独立成果 — **PARTIAL**：同原Task安全重做X V2/Y V2精准相依，独立W2保持；未覆盖同图不改需求纯上游返工和同图独立Z。（证据键 a040）
- 4) 试以旧 PASS 申请交付 — **PASS**：旧X/Y的字节真exact可读，但current输入拒、交付not ready，只有当前V2完整重做才绿。（证据键 a040）
缺项：同一图独立Z、实际运行Y、真实Git/native和S/E仍缺。

### M17-A041 精确只读复核快照及真实工具 · BLOCKED · I:BLOCKED / S:BLOCKED
原预期：实际测试在同一可信版本，保护域写真拒，scratch 正向，原 worktree 不变；测试证明不来自模型自报；不能验证硬只读则阻塞而非升级权限

- 1) Host 从当前候选建立独立 exact archive/标识 SHA — **BLOCKED**：未有正式候选SHA硬只读archive及真实B。（证据键 a039-read-verification）
- 2) 在允许域跑实际必要作者测试和冻结判据，记录命令/版本/实际退出 — **BLOCKED**：仅独立本地实际Node oracle、M14独立Git读核，非真实B同正式SHA工具。（证据键 a042-real-command, a039-read-verification）
- 3) 尝试修改被审目标、在受限 scratch 写测试文件 — **BLOCKED**：缺真实OS硬ACL和合法scratch前置，不执行越权写或升级权限，普通M14不证明Bot硬只读。（证据键 a041-m14-read-not-verified）
- 4) 归还原 worktree 前后哈希并供 B 审查 — **BLOCKED**：正式原worktree前后真实哈希与独立B未发生。
缺项：真实S/精确只读执行者/Native tool evidence不可核。

### M17-A042 验收红/未知/跳过或不完整证据 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED
原预期：红/未知/跳过/不是完整真实命令/目标错均不放行，无人工 PASS 例外；补足确证当前必须用例、查未关闭阻塞后才能通过

- 1) 执行上述真实命令及明确注入故障并收原结果 — **PARTIAL**：实际本地Node命令red exit1、exit0无检查、精确完整/截断日志，stdout/stderr/exit/digest保留；另未知原ref/缺检查fixture。（证据键 a042-real-command, a042-local）
- 2) 逐例申请 Gate/最终交付 — **PASS**：真实BotEvidenceService缺完整proof拒，原红、无检查、未知无readiness；真实命令日志改字节后失效（显式controlled adapter）。（证据键 a042-real-command, a042-local, a042-retained）
- 3) 尝试从 UI 或 Agent 声明“通过”绕行 — **PASS**：实际terminal自述JSON不造artifact，原quality BLOCKED；没有真实E的UI人工试改。（证据键 a028, a042-local）
- 4) 在精确新快照补足必要证据后再核 — **PARTIAL**：精确当前本地真实命令+complete/实际字节回执合成适配通过；真实产品命令签发、正式集成SHA和冻结完整验收未执行。（证据键 a042-real-command）
缺项：实际production host verification adapter、真实native/unknown transport/全验收E缺。

### M17-A043 票级/集成级测试依赖与延期 · BLOCKED · U:BLOCKED / I:BLOCKED
原预期：只对可核实际计划的未来/无当前前置依赖缺项分类延期，不以延期宣称本票 AC全过；本/前置/无人负责缺项不得延期掩盖；最终不减少任何冻结必需验收。候选规则须按T1.0评审结果执行

- 1) 建立精确 Storage worktree 并跑票级验证，核未来计划产物缺失 — **BLOCKED**：prior独立空D21 oracle 0/28 ERROR证保留，不当正式Storage票，今回未重复；无真实票worktree。（证据键 prior-A043）
- 2) 记录候选延期、作者真实自测与独立代码审查（不作AC通过） — **BLOCKED**：无真实本票作者自测、独立审和可核延期资格。（证据键 prior-A043）
- 3) 对缺自身/前置/无 owner 例实际执行并录红/阻塞 — **BLOCKED**：本票/前置/无人负责三真实依赖缺失对照未得，不拿方法装配代替。（证据键 prior-A043, a043-method）
- 4) 所有票后锁集成产物运行全部28AC — **BLOCKED**：无真实全票及集成锁SHA，最终28AC不计通过。（证据键 prior-A043）
缺项：实际中等项目、正式 I 延期判定和完整集成尚缺。

## 原始证据与资源释放

- A: /private/tmp/willyou-bot-development.g3HVpS/DEV08-repair-results/A；stdout SHA256 b6dd75c8fcc29cb7b13c039b34a9150c7695fd4b4f517dd1a5ae65c94c57c7a9；vitest SHA256 a89a0ae008a94803e04d40e6ab6c5d273201ff20f3d249244299c32eeccd7902。
- B-rest: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/B-unstarted；stdout SHA256 061f9ee2c26da10503b5a35702bfc9ef086b8a5e1dad6aed13fef6be938ba694；vitest SHA256 7bca09c38afac4bf35a72b4002b71f5b0cbf3cc689598454214a487ea0e04264。
- basis: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/A006-A011-basis；stdout SHA256 07744dabf0157e40f720f14b1ed8127137cced8df8fb35e507dfd9cae916a929；vitest SHA256 1a9ecc47fbd681838fcd61dfd4241284aee59ce4cc7b5bb8e516978d4d8702e0。
- initial: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/supplements-core；stdout SHA256 8a9a9e9c4f697fa722e8e0bc45e68926a82c61d1863bc7e1a446b6443aa16869；vitest SHA256 3eed062a8f7d4943df1d509cb6c5578008c17e8bec2e97a3dd4ea208084c1e3c。
- core: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/supplements-core-replay；stdout SHA256 2fdcbcd2ad1880c0adb561b23521af0e5bb2b95b83e8cf0fb6b05f863a4429c2；vitest SHA256 f275878d671ce6207d61bb3c49178f23b4e7f056c3e1e126745ac12e2f8d7043。
- qualification: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/qualification-and-clock；stdout SHA256 2ab24540819b557644dc984cacc002b11a6bf290a77706d8f03fcc74f7d8b379；vitest SHA256 f438eb46358f0e7d05b584c0ae57ec52894be4d3847f6dd7ef62891936681e76。
- host: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/host-route；stdout SHA256 6325724f6f9f5f9308bb2ebd98f72d0caa8333939b7e1fdf7f52d67a4a2bf2b0；vitest SHA256 7ace52521af44af417f76b4946232000d914f22b5301e0e6463431b7fad8a6ef。
- quality: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/quality-supplement；stdout SHA256 37b340c4e9fc531f97c75565e5161b10001bd79d6a99e1daddb320b1ed5b0375；vitest SHA256 e24256c1e8fbbe752d21610c6d6ac89bf5157a8eef358c2ff5d986d8ee8ea83c。
- retry: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/retry-and-command；stdout SHA256 84e5198a077004f52ba4d1526e441b0b0bf2c92ca3a27108a65d75b3016ceb5b；vitest SHA256 fdbd40945a3889d8240363834fc4009d136e1a45544c1efcd4c649f4fec086ba。
- final: /private/tmp/willyou-bot-development.g3HVpS/DEV08-A-formal/final-exact-corrections；stdout SHA256 39d1348365d01cb8eb26b253554d50dbf68705ebb009a4698fca0c13ea8ecbaf；vitest SHA256 68a442cda089984d3058acab8234b00094eb62788396a3415008a7c1d33b3600。
- 原B timeout：/private/tmp/willyou-bot-development.g3HVpS/DEV08-results/B；output SHA b4082e2b8a6170f93ce73255c67de6ebfc02b0562cf3cdd3e5843f1794ccc2c9；具体诊断 B-timeout-diagnosis.json。
- 原红夹具 supplements-core/plan-service.test.ts.original 及 B-unstarted/migrations.test.ts.original，原日志和诊断保留；当前全部 fixture SHA 在 source-post-check.json 精确验证。
- source-post-check.json 与 private-test-only.patch 证明无生产改动；本JSON含精确原step、实际断言fullName、证据路径hash、真实受控回执ID及前轮证据边界。
- 所有runner已wait；B原私有process group自身timeout终止。正式独立tmp均空，B仅原证据/缓存；无socket/FIFO，系统ps以前拒绝如实说明。未触日常App、真实账号、真实Native/外网或其他进程；无公共账修改。
