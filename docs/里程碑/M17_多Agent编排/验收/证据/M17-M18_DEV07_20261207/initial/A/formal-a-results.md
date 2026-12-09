# DEV07 A · M17 A2.0 纯 U/I 验收执行者原版本报告

合同 `6b4315b78ed6ac55d29319bc159f1e71dfb427ba5fa6539b349358e6d9597b50`；冻结源码 manifest `a31b88ac18bd64140a627e3bd45623e2cdb7a6291594b850b31bce2761b7ef92`（226+19全部匹配，整树仅五个专属测试文件有补充变化；源/业务代码/批准资产未改）。

覆盖合同中恰 12 条，原表108条中无其他单U或单I。原判据整例统计：**3 PASS（纯本机服务事务/收据）、7 PARTIAL、1 BLOCKED、1 FAIL**。真实 provider/native readiness 尚未验；若统一账采用额外严格的 F1/F4 实际native前置，A012/A013/A024仅归其本地服务通过。

实际新增/定向运行31条（30绿、1保留真实结构红），过滤未选不计正式跳过；复用冻结同版既有断言，不把子测试数当用例数。A043 新空Git项目独立oracle 0/28 为预期空基线（28 ERROR），不是正式Storage票或最终集成绿。

| 原ID | U | I | 整例 | 具体边界 |
|---|---|---|---|---|
| M17-A012 启动原键、来源及同键冲突 | PASS | PASS | PASS | 本例原判据仅启动原键/来源/未受理持久性，并非真实 provider 或启动准入通过。默认生产路径实际 blocked 与明确合成 prepared 对照均经过真实服务/SQLite；合法本机来源和键实际构造。F1真实模型能力仍未证，不把该本地原键判据通过写作真实预检/原生运行。 |
| M17-A013 接受原子性／竞态 | PASS | PASS | PASS | F4 明确受控注入与真正文件库事务测试；本例仅原子受理/收据/零重复派发，在当前版实际 SQLite、计划、Actor与两连接上核完。成功准入的其他native事实为显式合成 authority，不能证明真实目标能合法运行或 provider接受；故只按该本地事务原判据通过。 |
| M17-A020 非法依赖、悬空和关卡覆盖 | PASS | PARTIAL | PARTIAL | 生产 BotPlanService／AttemptService 的真实负例、原件及合法封存控制完整覆盖；但原步骤1“同 Host 正式计划接口”真 Tool 路由需要合法活动native/当前Gate；本轮由实际服务接口+合成current-native直接执行，不曾以完整 wy_work_submit_plan 原生桥提交。故不缩减I。 |
| M17-A021 输出范围与有序重叠 | PASS | PARTIAL | PARTIAL | 计划有序重叠/路径schema及当前产物 ref 已核；真实 ACL 范围外路径及前后票原生写、实际仓库资源领取无法证。 |
| M17-A024 委派同键重复／异意图及丢回执 | PASS | PASS | PASS | F4 原判据为真实M14持久接受和Handoff原键，不要求child模型真正开工。实际M14 AgentRunService/DelegationService+BotAttempt SQLite原事务及同数据库回查均通过；上游current/native transport为scripted、准入受控，始终零child原生启动，不声称真实模型派活。完整本地 receipt 合同通过。 |
| M17-A032 无效 FAIL、重复、未知不计数 | PASS | PARTIAL | PARTIAL | 实际独立 review receipt/次数、当前版本/unknown数据库逻辑通过；“真实 B 提交有效明确FAIL”的实际工具原件及原生review不是合成 proof 夹具可替代。 |
| M17-A036 明确安全临时失败仅一次自动重试 | PARTIAL | PARTIAL | PARTIAL | 显式 reserveReattempt 的一次上限/相同输入/原身份及unknown拒绝实测；当前生产无已证自动触发及实际安全失败分类/同原native重试接线，不能把显式fixture调用当自动行为。 |
| M17-A038 依赖版本于实际领取时核实 | PASS | PARTIAL | PARTIAL | 真实版本化artifact/门以及独立M14本地Git worktree实测，但并非同一实际Bot Work中前票经过真实审核/集成的下游原生领取。真实 Git authority 未核，不能拼接独立夹具冒充整体链。 |
| M17-A043 票级/集成级测试依赖与延期 | BLOCKED | BLOCKED | BLOCKED | D21四文件冻结核验通过，新专属Git空项目的独立oracle实际0/28（28 import ERROR，无代码。此乃预期公共夹具基线，不是正式Storage票或最终28AC）。未复用任何旧D21/D22输出。正式作者/独立审/当前集成需native与Git验证适配，延期策略也未获产品实际完整证据。 |
| M17-A067 父预算与并发在途预留／额度争用 | PASS | PARTIAL | PARTIAL | 同父Work预算、真实SQLite原子预留以及计量unknown策略通过；当前样本为实际服务中的准备任务角色/合成报价与结算，不是已接受真实两个子尝试/复核/返工及provider用量。F8真实原始计量条件未核。 |
| M17-A073 当前方法证据口径及换会话复验 | PASS | PARTIAL | PARTIAL | 实际27完整方法包/Registry/digest、实际受管context输入和缺证拒绝通过；真实原生会话加载、方法读取/消费、关闭同nativeId重新私有冻结投影及已批准旧字节续接未获证，普通M13投影不能代替。 |
| M17-A094 第四独立 Driver 接入公共上下文能力（非厂商特判） | FAIL | FAIL | FAIL | 该例明确允许第四独立替身，故无需真实provider即可判结构失败。实际 Registry map 成功添加第四后，AgentRunService.open 固定权限表拒绝 ask，未到 adapter.create/生命周期；这是冻结版真实架构红，不是环境错误。Generic Controller 四可见性/保续组合局部通过，不改红测。 |

## 逐原步骤结果
每条均保留合同步骤和实际结果；`PASS` 仅指该步骤已核范围，有原生/真实前置未执行者标 PARTIAL/BLOCKED/NOT_RUN，最终按上表。证据 ID 在 JSON 查具体测试全名、原始报告路径与 SHA。

### M17-A012 启动原键、来源及同键冲突（合同第51行）
原预期：同键同意图同一准备，异意图冲突，无权不读取/修改原键；不同确实独立工作可有新键；未受理无正式 Run，不以内容跨键去重

1. 原步骤：prepare(k1, intent1)，记录真实 prepareId
   - **PASS**：真实文件库记录 prepared fixture k1 的真实 prepareId/intent；默认无真实authority时亦记录独立真实 prepareId、明确 preflight-blocked。均0正式Run。（证据：A012, A012-default）
2. 原步骤：同源同键重放、异输入/伪造 prepareId 分别重放
   - **PASS**：同源同键返回完全原收据；改 plan digest、伪造prepareId 或 intent digest均拒绝。（证据：A012, A012-default, base-launch-key）
3. 原步骤：B 试查/接受 A 的准备
   - **PASS**：独立Work/伪造原入口查询与尝试接受其原键拒绝；不可信IPC发送者拒绝确认/读/prepare。原账不变。（证据：A012, A012-default, base-ipc）
4. 原步骤：同一合法源另独立请求、核原账
   - **PASS**：同一合法源另独立同内容Work获不同key、不同prepareId；原来prepare仍相同，整库2份准备、0 WorkRun/原生Run。（证据：A012, A012-default）

### M17-A013 接受原子性／竞态（合同第52行）
原预期：最多一份 accepted、一个 WorkRun 和原回执，提交前失败无半 Run/实际派发；提交后原结果可查，禁止新 key 重发；原被拒者无 Run

1. 原步骤：两个连接竞争 accept 原 prepare
   - **PASS**：第一个实际SQLite连接事务内写入后、提交前调用第二独立连接，busy_timeout=0 真 SQLITE_BUSY，提交后第二连接同键返回第一accepted；1 WorkRun、1 snapshot、1接收凭据。（证据：A013）
2. 原步骤：注入提交前失败并核数据库、原派发计数
   - **PASS**：注入提交前失败；真实SQL trigger 在 plan seal/actor提升后阻止accept更新，WorkRun、Nodes、Snapshot、事件没有半状态，候选、确认和准备绑定仍原样，未新增M14 child/Run。（证据：A013, A013-plan, base-rollback）
3. 原步骤：另合法请求提交后丢响应，按原 key 查询并重放
   - **PASS**：另独立真实准备事务提交后由本轮控制点丢响应；原key查询并重放同accepted，不允许换新key。默认生产被拒对照零Run。（证据：A013, A013-plan）
4. 原步骤：重开 DB 对账
   - **PASS**：重新建立文件数据库连接读取原报告，重新接受完全相同；唯一 WorkRun/原接收/真实计划。独立拒绝对象没有Run。（证据：A013, A013-plan, base-atomic）

### M17-A020 非法依赖、悬空和关卡覆盖（合同第64行）
原预期：各非法均拒，原合法计划及授权不改，无执行领取；对照可接受，拒绝有具体规则与可核事实，不由宿主直接替负责人拆票

1. 原步骤：严格用相同 Host 正式计划接口提交各负例
   - **PARTIAL**：实际 BotPlanService.submitPlan 逐件独立提交6类负例：self、cycle、missing-ref、bad-delivery、missing-criteria、missing-boundary；得到实际定位诊断。未通过真实 native HostTools 路由。（证据：A020, base-plan-invalid, base-group-boundary）
2. 原步骤：查询拒绝规则与原计划事实
   - **PASS**：每件原错误 document 和原计划revision查询完全一致；原sealed和授权引用无变，诊断逐项可核。（证据：A020）
3. 原步骤：尝试引用非法票派发
   - **PASS**：实际 AttemptService.reserve 非法拒绝票；零尝试/零child。（证据：A020）
4. 原步骤：移除违规构造合法对照并重新封存
   - **PARTIAL**：实际合法修订提交/封存，原件保留，2合法pending节点/0child。其现行actor/其余preflight证据合成，正式真实Host入口与合法native仍待核。（证据：A020）

### M17-A021 输出范围与有序重叠（合同第65行）
原预期：无授权或无序冲突拒绝；有合法顺序、scope 和当前输入可接受；后票不得以旧 HEAD 提前执行，真实写不抢资源

1. 原步骤：提交两票无序同写、再提交范围外输出
   - **PARTIAL**：实际计划验证无依赖两写重叠报 write-overlap；实际提交 ../out 越界路径报schema-invalid。并非真实OS ACL试写。（证据：scope-overlap）
2. 原步骤：核拒绝且无真实 child
   - **PASS**：前述负例均 rejected；独立现有计划和未派发状态保持，无扩展领取。（证据：scope-overlap, A020）
3. 原步骤：提交拥有明确依赖与当前产物交接的合法共文件计划
   - **PASS**：真实计划提交两任务同 ordered.txt 写，明确依赖和当前产物ref，作者/复核/下游合同入账，前置未过不得领。（证据：A021-A038）
4. 原步骤：实际前票通过、后票领取核真实基线
   - **PARTIAL**：V1明确受控review FAIL阻塞；V2及受控独立两维PASS并终态后原 downstream 持久领取准确V2而非V1，actual child/Run为null。未执行实际同文件写、原生资源时序及真实HEAD Gate。（证据：A021-A038, A038-git, base-gate）

### M17-A024 委派同键重复／异意图及丢回执（合同第68行）
原预期：一原键一真实 child/attempt；重复返回原收据，异意图冲突且不改原事实；无法确认时只核同键、不换 ID、不额外派发

1. 原步骤：实际派 X 后重复完全同合同
   - **PASS**：实际Bot reserve、beginDispatch、M14 delegateManaged 原事务插入真实child Task/turn/relation/attempt；重复合同返回唯一原handoff，重复beginDispatch mayIssueNative false；未授权前拒绝0relation。（证据：A024, base-handoff）
2. 原步骤：用同票/同 key 改说明意图
   - **PASS**：同票同原键改说明在实际AttemptService.reserve拒绝异意图，原handoff digest保持。（证据：A024）
3. 原步骤：模拟接受提交后响应丢失，按原 key 重查
   - **PASS**：真实M14接收提交后由控制点抛lost response；实际reconcileDelegation查询原parent+request key，恢复原真实child和attempt id；再调用不发native。（证据：A024）
4. 原步骤：对账 M14 relation/attempt 与候选 HandoffReceipt
   - **PASS**：真实SQLite relation=1/attempt=1/handoff=1，child关联实际父Task，handoff文件SHA与原收据一致。原native child启动=0。（证据：A024）

### M17-A032 无效 FAIL、重复、未知不计数（合同第81行）
原预期：无效/未知/重复/过期不充成多个明确审核失败；一个真实有效失败至多计一次；旧/未知原键不重发，不能靠临时错误伪造当前判定

1. 原步骤：以真实 B 提交无合法问题/依据的 FAIL
   - **PARTIAL**：实际独立成员/attempt绑定的quality.submitReview用缺issue的FAIL拒绝，失败计数0；review证据来自明确合成源。（证据：A032）
2. 原步骤：提交一个有效明确 FAIL 后重复或同 SHA 伪造新计数
   - **PARTIAL**：有issue+对应负证合成对照真实入库FAIL，重复同收据返回原件、同版本新键拒绝，始终count=1。未执行真实reviewer输出来源。（证据：A032, base-four-fails）
3. 原步骤：另版传输中断原结果未知，核原 key
   - **PARTIAL**：新V2审查尝试使用V1原引用拒绝；受控M14 turn=unknown、原key读取相同，mayIssueNative=false；非真实原生传输中断。（证据：A032, base-blocked）
4. 原步骤：对账 review chain、次数和原历史
   - **PASS**：真实持久底账 review_receipts=1，failureCycle=1，历史V1可查，unknown保留其原尝试/键，不作新业务FAIL。（证据：A032）

### M17-A036 明确安全临时失败仅一次自动重试（合同第85行）
原预期：同输入明确安全有据才一次 retry，保留两收据；后续失败停止/待处置，未知、权限/预算不自动 retry，临时错误不计明确审核 FAIL

1. 原步骤：模拟实际安全临时终态，核已停止/原操作影响
   - **PARTIAL**：受控M14 turn failed；无合成drain禁止 settle，补受控drain后实际失败记录。未执行真实操作副作用/安全分类。（证据：A036）
2. 原步骤：观察 Host 同输入仅一次新 Attempt 自动重试
   - **BLOCKED**：显式原服务 reserveReattempt 相同输入一次，复用同child; 未观察Host自动触发或真实native重试。〔代码边界附后〕（证据：A036）
3. 原步骤：让第二次真实明确失败
   - **PARTIAL**：受控第2次失败后显式第三次 transient-retry 被一次上限拒绝，两Attempt、0业务review FAIL。自动需要用户的真实调度结果未验。（证据：A036）
4. 原步骤：另用权限拒绝/预算/unknown 例检查是否自动重试
   - **PARTIAL**：撤去合成安全许可时显式retry拒绝；独立原unknown不允许再发/换键。既有父额度拒绝实测，真实权限/预算拒绝的自动分类/不重试路径未验。（证据：A036, base-budget-turns）

### M17-A038 依赖版本于实际领取时核实（合同第92行）
原预期：等待不提前执行；前票当前通过及实际集成后才启动后票，以真实新版 SHA 为输入，不用受理时旧 HEAD；旧版结果不放行

1. 原步骤：登记前/后票并让后票先等待
   - **PARTIAL**：同工作实际计划前后票，后票pre-gate不能领；局部Git夹具记录登记前HEAD。未产生真实原生待派发记录。（证据：A021-A038, A038-git）
2. 原步骤：确认前票产出/审核通过/真实集成新 SHA
   - **PARTIAL**：真实artifact V2及合成review PASS后可领；独立M14本地真实commit/cherry-pick/merge check且parentHEAD改变。非同一实际 Work 的原生审核及集成。（证据：A021-A038, A038-git）
3. 原步骤：后票实际领取并核 worktree base、输入 refs 和 native 开始时间
   - **PARTIAL**：真实Bot下游reserve绑定V2 ref；独立M14工作副本new base=integrated SHA，实际内容一致；未核该Bot原生开始时间。（证据：A021-A038, A038-git）
4. 原步骤：试提交旧前置基线的成果
   - **PARTIAL**：真实artifact输入V1被 repo.assertInputsCurrent 拒绝；M14实际父HEAD移动否定旧合入校验。未执行实际Bot提交旧Git基准成果。（证据：A021-A038, A038-head）

### M17-A043 票级/集成级测试依赖与延期（合同第97行）
原预期：只对可核实际计划的未来/无当前前置依赖缺项分类延期，不以延期宣称本票 AC全过；本/前置/无人负责缺项不得延期掩盖；最终不减少任何冻结必需验收。候选规则须按T1.0评审结果执行

1. 原步骤：建立精确 Storage worktree 并跑票级验证，核未来计划产物缺失
   - **BLOCKED**：新隔离候选和独立oracle已建立并实际跑空基线；未能产生真实Storage票worktree/作者测试，非票级步骤已执行。（证据：A043-empty）
2. 原步骤：记录候选延期、作者真实自测与独立代码审查（不作AC通过）
   - **NOT_RUN**：无正式Storage产物/真实独立review；不虚构可延期分类、实际自测或AC通过。（证据：未执行）
3. 原步骤：对缺自身/前置/无 owner 例实际执行并录红/阻塞
   - **NOT_RUN**：未建立缺本票/前置/无owner独立真实业务对照；空样例ERROR不能替代这些逐例。（证据：A043-empty）
4. 原步骤：所有票后锁集成产物运行全部28AC
   - **NOT_RUN**：没有实际全部票/锁定集成产物；独立空oracle的28 ERROR保留但不计最终集成验收。（证据：A043-empty）

### M17-A067 父预算与并发在途预留／额度争用（合同第136行）
原预期：限额在同一权威准入原子实施，不能两个任务各自认为拥有同一余额；拆任务/改会话/下级覆盖父级无效；原数值/在途未知不安全时停止新派发，不以测试预算当产品默认

1. 原步骤：准备两合法独立任务并同时尝试领取
   - **PARTIAL**：同Work两独立角色通过同事件环两竞争调用实际tryClaim；1获资格1拒绝，第三及新会话均拒绝；该模型/权限采用合成。（证据：A067）
2. 原步骤：核实际父约束、在途存量与原子授予
   - **PASS**：真实父额度60、在途原子40、仅一持久预算操作；既有声称资源变化真实事务回滚不留预算。（证据：A067, base-budget-rollback）
3. 原步骤：第二项尝试拆分/新会话或局部更高规则
   - **PARTIAL**：同父Work换任务/另成员新会话不增加额度，跨scope提高预算请求被拒；实WorkRun子尝试/必要复核/返工并发尚缺。（证据：A067, base-budget-turns）
4. 原步骤：原调用完成后按真实用量重新判资格
   - **PARTIAL**：合成原用量10落账使第二40可领、占额50；之后原unknown使其他请求均拒绝。没有真实provider原始用量，不计F8正式。（证据：A067, base-budget-turns）

### M17-A073 当前方法证据口径及换会话复验（合同第147行）
原预期：D24 已确认 R32：宿主校验完整包及准确版本、记录实际会话加载和必要访问/使用以及相关工具/成果证据；纯送达/目录/自报不能代替必要证据。不需证明认知或为凑数重复有效同版/同会话读取；同 nativeId 也不能推定原投影仍在，实际入口重建/核证后方继续；旧版/旧会话不冒充当前，证据不足阻塞

1. 原步骤：真实记录 package SHA/原生输入可见与实际读取/消费
   - **PARTIAL**：实际27包完整SHA/文件、真实BotContextRuntime当前合同选定包 digest，SKILL/CHECKS逐字节读取。读取为宿主服务所返，RoleContextReceipt=0，未验证原生看到/消费。（证据：A073, base-method-complete, base-method-plan）
2. 原步骤：同会话原任务返工核真实绑定和所用方法，关闭后用同 nativeId 重开且省略原投影的负例，核正式恢复在新的私有投影重新提供同冻结入口、旧来源变化时仍读取原批准字节
   - **PARTIAL**：受控同原Task/binding新turn仍返回同冻结包原字节（并非实际native重开）；变包附属文件后明确拒绝，无静默替换。普通M13每Run私有投影及集合相对文件通过，但受管同nativeId重开/省略投影负例待实际核。（证据：A073, A073-projection1, A073-projection2, A073-projection3, base-method-tamper）
3. 原步骤：更换实际 binding/版本并尝试旧回执
   - **PARTIAL**：旧原turn终态后实际runtime.current(old identity)拒绝，后续当前turn对应包变更拒绝；没有真实不同native绑定/版本原操作回执。（证据：A073, base-method-plan, A094-effect）
4. 原步骤：仅送达但无当前必要实际证据时申请推进
   - **PASS**：仅有真实宿主提供的字节，无实际native能力证明时 context.readCurrent、beforeEffect 均拒绝且0 durable RoleContextReceipt；未将送达当消费。（证据：A073, base-method-complete, A094-read）

### M17-A094 第四独立 Driver 接入公共上下文能力（非厂商特判）（合同第183行）
原预期：第四替身按同一注册和生命周期接口复用静态保续、动态 MD、安全门和单一回执；不改 Bot 业务、角色/工作流、不依赖厂商事件必到；结构结果不能冒充任意未来实际驱动兼容

1. 原步骤：在现有 Registry 增新 adapter 及声明，公共业务没有新品牌/模型分支
   - **FAIL**：实际注册表map加入独立第四driver fixture并声明managedContext proof，真实AgentRunService.open:116拒绝“不支持的权限档位：ask”，权限和DriverId闭合集合，未创建第四实例。（证据：A094-red）
2. 原步骤：同一受管输入测试静态装配、原生自行压缩事实/两种事件可见性替身、当前 MD 再读/合同换版、恢复配置及回执
   - **PARTIAL**：通用 ManagedContextController（无厂商分支）实际SQLite4 mode/notification组合通过静态正文/当前动态合同/换代读；第四实际Driver生命周期、恢复配置未到达。（证据：A094-mode1, A094-mode2, A094-mode3, A094-mode4, A094-static）
3. 原步骤：测当前动作 Gate、失证/原键、无通知合法继续、禁止旧版；观察公共宿主不主动发 compact/改阈值、动态系统 append 不出现
   - **PARTIAL**：Controller真实读/分页/撤权/失证/旧合同、可靠事件无通知替身、原key实际仅一AgentStore turn、静态未拼动态实测。第四端到端无实际runtime；不能据fixture声称真实原生自主压缩或宿主没有调用任何阈值。（证据：A094-read, A094-gate, A094-notice, A094-effect, A094-mode1, A094-mode2, A094-mode3, A094-mode4）
4. 原步骤：普通任务行为对照
   - **PASS**：既有实际AgentRunService普通Codex scripted adapter正常，受管需原准入且另binding；不要求真实第四 provider。（证据：A094-ordinary）

## 原始证据文件及 SHA-256

- B：exit 0，94.17s，timeout=False。
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV06-final-results/A/output.txt` → `4a009b66555ab5ef5f4eb0bcd48041b282d2d3434083f04e6490c8b2ff56befb`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV06-final-results/A/vitest.json` → `77ea5a35f579bc9d523eec214739a79239f21260b324e902a453124dd9715d7a`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV06-final-results/A/result.json` → `9c405a4f7b716fa64f83341cb77c2ccd11dd77e2e4b787815e7a734dbe4a5d28`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV06-final-results/A/command.json` → `5d02282340d70dc90912f4e652cf7c23612d38a17c183d4522ac991ba935bdd3`
- T1：exit 1，14.51s，timeout=False。
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-1/output.txt` → `cfb7a1fa33d4aa4dcb6d66e3ce5ffe8d49ac375619b96e78ca5d54790ad5a73d`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-1/vitest.json` → `26f064bc9a39fc71624da0a722a55c98cf7f9101f99007b4a4ae91f4eda9179e`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-1/result.json` → `2f4fed8db7ad543e6026dffb25824b6427a2e2a8c86f29158e835934baecd4a1`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-1/command.json` → `f6f8f50547e64f3987eefb41f4b4e0bb76ecd757ef016c55825f9e3898308fcf`
- T2：exit 0，3.61s，timeout=False。
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-a073/output.txt` → `bdf7962a899924fd79938dc61203dae8d9c18fb80b69dfc100c441ff7b72726a`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-a073/vitest.json` → `9b8601cd28baf61e2a3b57acb85a4f4bc829fb73020f30028fa0b5d018813d5c`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-a073/result.json` → `fad18d2eac963e25a4c49ae96fdc9254f851facd9b5a388e4e9d405d9a93bf3a`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-a073/command.json` → `4eb7a562059cd019152f556c238168c2b0d325c9100cfbb2c6def5afa2cdd15a`
- T3：exit 0，2.14s，timeout=False。
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-actual-default/output.txt` → `086332b6b88ed2693068052010fabdbd49ecfc7ba8d88f125f7829b1dcb8c5b4`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-actual-default/vitest.json` → `1396198f28eb934aceb3a629076ba90b3216d3d517446806687bcf7fe0b35867`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-actual-default/result.json` → `ea85653c805dab87f42482919e84035b5c2af2d72d111abd21a86acc4b2925aa`
  - `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/supplement-actual-default/command.json` → `832dfc9deee684cf0e46522252c9ea16b719bc86acbab44396aa721847dbf1b9`

- A043: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-formal/A043-baseline/oracle.json` → `4e4856379d43b73636b154ff17f2b1db70ec1bc71da4589878ecf56d78b108f9`；`summary.json` 含原冻结4 SHA、独立Git commit、退出1。
- `supplement-fixtures.initial.diff`／`a073.diff`／`final.diff` 保存可恢复测试夹具版本；`source-post-check.json` 整树比对。
- 原版本A094红保留：`AgentRunService.open:116`，实际第四Driver入表后 `resolveTier` 国内三项固定表拒绝ask；本轮不改生产、不重跑红。
- 所有本轮测试进程及oracle已wait/退出，无真实日常App、账号、模型或外网打开；只保留专属证据和夹具以供复验。公共账未改。
