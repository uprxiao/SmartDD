# M17 正式 A067–A085 DEV09 A-next 局部验收（阶段一）

基线：4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2；245 overlay + 19 approvedAssets 全 SHA 相符。
实际 I/U 证据：真实 SQLite、私有文件、Git 及正式服务；native/sender/ACL/usage 适配为明确合成或未安装。无模型、日常数据、真实 App 与外网。
19条 PARTIAL，整条 PASS=0；执行 {'total': 45, 'pass': 43, 'fail': 2, 'distinct': 43, 'businessRed': 0, 'fixtureRedPreserved': 2}（初红2为夹具，原红及定向复验保留；产品红0）。

## M17-A067 父预算与并发在途预留／额度争用 — PARTIAL (U/I)
判据：限额在同一权威准入原子实施，不能两个任务各自认为拥有同一余额；拆任务/改会话/下级覆盖父级无效；原数值/在途未知不安全时停止新派发，不以测试预算当产品默认
- 1) 准备两合法独立任务并同时尝试领取：PARTIAL；封存正式同一父 Work 三个独立计划节点，实际 child/accepted turn/委派原行；两独立 SQLite connection 同宿主交错请求。 证据：budget-method
- 2) 核实际父约束、在途存量与原子授予：PARTIAL；真实准入事务只授予一笔40微额预留，父估算总50，第二保留原队列；核一条预算账。 证据：budget-method
- 3) 第二项尝试拆分/新会话或局部更高规则：PARTIAL；同子新增 accepted turn、第三角色、旧预算CAS提高均不新增预留；未执行真实 provider 会话/硬金额。 证据：budget-method
- 4) 原调用完成后按真实用量重新判资格：PARTIAL；第一原件完成及本地合成可信10微额收据后，同第二原 admission 获准；unknown 后剩余再派拒绝。 证据：budget-method
缺项：F8实际 provider 原用量和真实并行 native 样本不可核；本地事务实际、双连接但非两排他 OS 进程，测试估算不是默认/硬费用。

## M17-A068 明确预算到限与待核范围隔离 — PARTIAL (I/E)
判据：受影响范围停止新派发，原成果/用量/错误保留、未完成必要审核不放行；无自动加额、重试或换人，未知只核原键且不记0；另一 Work 不误停止
- 1) 触发真实业务预算控制/已知客户端异常，核在途收尾和部分成果：PARTIAL；本地真 Artifact、真 A attempt 当前 PASS，父次数1使 B领取拒绝；原 V1 与用量保留，交付未就绪。 证据：budget-method
- 2) 尝试自动重试、提高规则、换模型、拆分或跳过复核：PARTIAL；旧阈值 CAS/未授权 IPC 不加额，同新原队列无换模型；本轮未真实客户端报预算异常、全部自动策略。 证据：budget-method
- 3) 对原未知使用原键查询并核预留：PARTIAL；B 原已发行后 controlled unknown，真实 SQLite 操作保留、同键不可领、金额 null，稳定成员占用 unknown。 证据：budget-method
- 4) 观察另一独立 Work 与用户反馈：PARTIAL；独立第二 Work 已领并保持 active，原 W 交付 gate 仍待；没有真实群/UI反馈。 证据：budget-method
缺项：F8真实批准客户端/供应商限额停止、原 native 请求/真实部分输出、App反馈 E 缺。

## M17-A069 经有权用户追加额度或改范围 — PARTIAL (U/I/E)
判据：只有经受权的显式新决定且原操作/资源/版本安全，才允许必要派发；未知无法核不得用追加额度绕过。保留旧预算及原因，不自动修改已受理工作或抹旧用量
- 1) 先用无权用户/旧 SOP 试继续或提高额度：PARTIAL；真实 registerRPCRouter + BotControlController 使用显式 synthetic trusted sender 负例和跨项目；无权/旧 CAS 无新增预算。 证据：budget-method
- 2) 有权用户明确追加有界额度/合法缩小范围/停止：PARTIAL；可信本地用户正例只追加1次有界额，旧政策/原用量完整。未实缩小范围路径。 证据：budget-method
- 3) 在仍 unknown 的旧尝试上试派发，后核实际终态/旧资源：PARTIAL；旧 B unknown 占用、同键拒绝，追加新额仍不可原键重发；未取得 B 真实终态/排空。 证据：budget-method
- 4) 按新合法决策重新预检、核唯一新必要尝试和旧账：PARTIAL；新授权且独立 C 可领，旧账3政策/3操作不抹原值；原 unknown 不解除，未执行真实 native。 证据：budget-method
缺项：实际本人决策/端到端 App、旧 unknown 的真实安全清收和重预检供应商缺。

## M17-A070 完整方法绑定、实际消费和两方法一会话 — PARTIAL (I/E/S)
判据：主与辅助同一任务/独立成员会话，不额外派新 Worker；SOP 据实际任务触发已绑定方法，宿主独立执行准入/Gate，必要包/附属、精确版本/授权及实际读取消费可核；只有送达/发现或读 SKILL.md 不足以宣称R32已满足，不自动载入未绑定条件包
- 1) 在实际实例选择稳定版本，核 M13 Registry 完整树/依赖及执行清单：PARTIAL；真实 M13 Registry / OfficialBotMethods 27包，全树SHA/license，明确两个已绑定精确ID。 证据：foundation, budget-method
- 2) 真实预检并在该任务真实原生会话投影：PARTIAL；实际封存同一节点、同一M14子Task/attempt/binding，BotContextRuntime 当前输入提供两包 SKILL/CHECKS 共4文件真实 bytes。 证据：budget-method
- 3) 根据真实可核方法访问/消费与必要工具结果查主/辅助及附属：PARTIAL；直接 host readInput 核逐件精确 SHA；无真实读取消费/工具，缺 native qualification 阻断 readCurrent/effect。 证据：budget-method
- 4) 核实际任务/会话数量与未选条件包：PARTIAL；实际2 M14 Task（负责人+1子），1 attempt/节点；未选择第三包无 ref。 证据：budget-method
缺项：真实 Driver 许可、加载、实际使用/附属/原始相关工具与原生 session E/S 缺；仅文件送达不可认 R32。

## M17-A071 缺附属、附属漂移、同名及缓存反证 — PARTIAL (U/I/S)
判据：不因主文件或名字匹配放行，不继承旧摘要；同名/缓存/namespace 真实识别，缺必要包阻塞；不能覆盖全局文件或暗换包；合法恢复按原冻结规则
- 1) 记录原 Registry 包 SHA及 native effective ID：PARTIAL；真实官方 Registry 完整包摘要/所有附属清单；实际 distinct 同名用户包和普通投影；native effective ID 未核。 证据：foundation, budget-method
- 2) 逐例使附属缺失/摘要变更、同名歧义或缓存旧字节：PARTIAL；私有试件删除/漂移 CHECKS，旧摘要拒；同名 namespace 及 linked/附属不被现有 Registry覆盖。 证据：foundation, budget-method
- 3) 执行正式预检/派发并核真实目录、版本及拒绝：PARTIAL；冻结已验证计划重新预检、缺件和漂移拒绝，0 WorkRun；旧缓存字节/真实原生 effective 名称未跑。 证据：budget-method
- 4) 在授权冻结版本恢复后重新核验：PARTIAL；恢复准确批准 CHECKS 原字节/hash/权限，原拒绝收据关联新请求预检 prepared，0实际派发。 证据：budget-method
缺项：真 native 有效ID/旧缓存/项目同名 namespace trace S 缺，非真实全链。

## M17-A072 多驱动真实强制权限／只读与受准包 — PARTIAL (I/S)
判据：精确受准包/必要附属实际可读、即使 native 可发现的未准包也不得成为授权，未授权访问/被审写真实拒绝；只读测试通过受限 scratch；无法证明强制权限的必要节点阻塞，不通过提示/其他命令或全局放宽绕过。对可用驱动不以单一正向当全部验证
- 1) 在每实际 driver 预检安全范围和 native 有效包路径：PARTIAL；真实合法包/精确声明路径查询，缺真实 native capability 启动拒；不启动实际 Codex/Claude。 证据：budget-method
- 2) 真实工具尝试读取主/附属、访问未批准包/外部资料和写被审 worktree：PARTIAL；仅直接 host 读取两个合法包真实字节；不做原生越权操作。 证据：budget-method
- 3) 在实际只读快照＋私有 scratch 跑合法测试：PARTIAL；真实只读源服务与本次私有Git worktree证据有限；未执行真实 native 私有 scratch。 证据：foundation, method-fixture-replay
- 4) 对硬约束不能证的驱动尝试同任务：PARTIAL；无 native 资格/ACL不可由提示替代，contextForLaunch、readCurrent、effect 均拒绝。 证据：budget-method
缺项：真实每驱动强制 ACL/S 及合法 scratch、同场正负控制缺。

## M17-A073 当前方法证据口径及换会话复验 — PARTIAL (U/I)
判据：D24 已确认 R32：宿主校验完整包及准确版本、记录实际会话加载和必要访问/使用以及相关工具/成果证据；纯送达/目录/自报不能代替必要证据。不需证明认知或为凑数重复有效同版/同会话读取；同 nativeId 也不能推定原投影仍在，实际入口重建/核证后方继续；旧版/旧会话不冒充当前，证据不足阻塞
- 1) 真实记录 package SHA/原生输入可见与实际读取/消费：PARTIAL；实际包 SHA 与 host refs/真实 bytes；不声称模型读取或消费。 证据：method-fixture-replay
- 2) 同会话原任务返工核真实绑定和所用方法，关闭后用同 nativeId 重开且省略原投影的负例，核正式恢复在新的私有投影重新提供同冻结入口、旧来源变化时仍读取原批准字节：PARTIAL；相同 child Task/binding 新 turn，旧 identity 不可 current，当前 ref 仍4准确版本；未同 nativeId 实际重开丢投影。 证据：method-fixture-replay
- 3) 更换实际 binding/版本并尝试旧回执：PARTIAL；新 turn 拒绝沿旧读取；本轮未新 binding/版本实际 native。 证据：method-fixture-replay
- 4) 仅送达但无当前必要实际证据时申请推进：PARTIAL；只有 host bytes，无 qualified native，动作 gate 拒绝，实际 context receipt=0。 证据：method-fixture-replay
缺项：同 nativeId 关闭再开、原投影缺失/重新投影准确旧冻结包、真实读取未执行；不能计完整 U/I。

## M17-A074 项目强制规则、条件 Skill 和工具授权隔离 — PARTIAL (U/I/E/S)
判据：项目强制规则及现有权限优先，工作树变化不漏原规则，实际文件存在或 native 名称可见不能代替原项目选定清单/授权；不选非必要包不阻塞，必要者完整核验；Skill 内容不得授予脚本/更高工具权限，未经许可动作拒绝
- 1) 从原登记 projectId 解析规则，建同 commit 的实际私有 worktree；保留裸 cwd Registry 可能漏原规则的负例和 tracked 规则文件存在证据，核正式执行选定清单仍含原规则：PARTIAL；私有实际 Git worktree 同commit含 tracked 规则；BotContextRuntime staticRole使用原登记projectId/path和实际SHA，原文件改变即阻断。 证据：method-fixture-replay
- 2) 负责人/作者记录条件方法选/不选依据并派发：PARTIAL；合法 plan 没选方法则 current refs无方法；双方法与未选条件包另见A070。 证据：budget-method, method-fixture-replay
- 3) 让一个方法请求未获准脚本/外部访问：PARTIAL；未实际执行外部/未准脚本；fixture Host拒绝普通未准路由，实际调用数0。 证据：phase1-workflow
- 4) 查真实工具授权、项目规则与证据：PARTIAL；原规则冻结 SHA/实际 worktree 文件准确；未核裸cwd Registry漏原规则、真实工具ACL。 证据：foundation, method-fixture-replay
缺项：真实 native 规则装载/条件方法选择/获准工具，裸cwd Registry 反证和真实 E/S 仍须独立。

## M17-A075 实际撤权与在途请求/投影清理 — PARTIAL (I/E/S)
判据：新派发和工具实时遵撤权，旧已发按真实状态收尾；不能推断可抹模型已读外部历史，旧访问入口不授新权限；必要方法/权限无法证不继续；无关任务正常
- 1) 发起真实已授权操作并在可确认活动点撤权：PARTIAL；正式 2 子真实 M14 admitted/issued 行，以 controlled native 与 local actor revoke 在活动点撤回。 证据：budget-method
- 2) 尝试后续读取/工具/派发，查看 scope 与实际 broker 阻断：PARTIAL；撤回后实际 actor/context/read/artifact拒绝，另一子保持 current；未执行实际强制 OS broker。 证据：budget-method
- 3) 核原已发请求按真实回执收尾/unknown：PARTIAL；已发原尝试不修改，受控真实体 unknown 原 admission 仍占用而不假释放。 证据：budget-method
- 4) 重新打开旧文件/历史及必要续接，逐项检查：PARTIAL；另一子实际 artifact/质量 PASS 与 safe drain；未同原真实 native session 历史重开/投影清理。 证据：budget-method
缺项：真 driver 的 ACL/在途 broker 拒绝/历史重开 E/S、独立W运行隔离与真实权限撤回（此例是同W另一子）缺。

## M17-A076 官方包、推荐配置与实际模型身份 — PARTIAL (I/E)
判据：可用的真实配置回执与实际尝试对应，不能从目录/网关断言推导真实物理模型；独立审核不要求模型不同。官方适配只在授权许可/完整真实包满足时发布，不内置未审方法/凭据或直接运行上游自主调度
- 1) 核正式发布候选对应确切来源/全树/许可及适配裁剪，使用实际 M13 安装：PARTIAL；产品已有冻结19源/27完整包，真实SQLite安装、全SHA/许可证、原版本ID；官方唯一六岗团队。 证据：foundation, phase1-workflow
- 2) 核用户同名包不覆盖且选定实际 ID：PARTIAL；真实普通同名用户包未覆盖，M13投影仅原用户ID。 证据：foundation
- 3) 以获准有效 Profile/model 发实际工作/审核核原生 session/turn/reported model/effort：PARTIAL；六实际成员受控 profile 映射；不调用真正已批准模型，无原生 session/turn/reported model。 证据：phase1-workflow
- 4) 目录有模型而实际不可用的负例不替换配置：PARTIAL；受控目录含目标而实际 offering offline，observeBotProfile明确 blocked，其他默认模型不替换。 证据：phase1-workflow
缺项：实际原生模型/effort/身份和业务审核 E 缺。

## M17-A077 完整官方六岗需求研发协作闭环 — PARTIAL (I/E/S)
判据：确认后无需逐次用户决定技术分工；六岗按需、角色/模型/方法从冻结配置、宿主必要条件强制；独立设计/实现两门可同独架，两个维度不冒称两个不同审核者；作者、独审、QA不同实际身份，真实覆盖/独立实测另账；必要实际产物/通过/失败及当前版本可查，不自动合主分支/发布。不得将旧 D19/D21/D22、D41 E 或原型计为正式通过
- 1) 用户与真实负责人明确高影响目标/授权，产品按需专业准备，确认后自然形成动态计划、实例及必要关卡，主架按实质设计需要参与且必带独架同版设计评审：PARTIAL；真实六岗官方候选实例/三规则，冻结确认后候选七节点含主/独架、必要评审；漏排设计/实现门拒绝。 证据：phase1-workflow
- 2) QA 独立准备行为用例、产品实际核业务覆盖：PARTIAL；实际结构含QA cases→产品coverage；未真实QA编例/产品审核。 证据：phase1-workflow
- 3) 默认一研发岗位，实际可独立任务/资源需求才增加同岗实例，真实实现、作者自测及当版代码交接；独立架构师核同版工程/业务两维，原作者修改后原评审者复审：PARTIAL；一研发实际计划节点，同独架两个角色任务；本组未真实代码/作者、完整业务复审链。 证据：phase1-workflow
- 4) 按需要集成并锁当前版、适用审查和覆盖通过后才允许独立 QA 实际执行，测试缺陷交实际责任研发、仍按 R28 对当版复审/复测：PARTIAL；QA execution依赖当版实现/独审/coverage/cases；无真实集成/独立 QA 运行。 证据：phase1-workflow
- 5) 负责人核当前真实计划/Gate/全部证据交付，另用简单任务验证不强制全员：PARTIAL；同官方团队简单需求单产品节点合法；实际冻结7节点/4门，未 M17 真实新28AC交付。 证据：phase1-workflow
缺项：六岗真实共同业务 E/S、F2 28AC及所有独立原生专业结果未执行。

## M17-A078 非研发文档团队及独立代码质量评审 — PARTIAL (I/E)
判据：自定义配置可用，通过职责和自然委派组织；非修改代码评审不强启研发写/集成，非 Git 文档不伪造 Git，按真实类型及独立关系验证；无新业务专用执行器或公共流程产品
- 1) 在产品配置中创建合法自定义工作类型、成员/SOP/Skills：PARTIAL；真实自定义 WorkType、成员/SOP和实际 team, 两独立 fixture Work。 证据：phase1-workflow
- 2) 负责人按已确认范围分别实际派发代码评价、文档作者及独立审核：PARTIAL；真实本地计划/尝试派发至作者与具体独立审；一非 Git 文档、一 enforced-read-only read scope 代码评价合同。 证据：phase1-workflow
- 3) 查真实非 Git 产物版本/摘要、实际可验证文档或代码审查范围：PARTIAL；真实不可变文档Artifact、各SHA及review，源 sample 文本不变且0 Git proof；非真实 native 只读强制。 证据：phase1-workflow
- 4) 交付并核现有引擎/状态/授权相同：PARTIAL；同一实际 BotPlan/Attempt/Artifact/Quality 交付 readiness true；无另业务执行器，未真实最终App交付。 证据：phase1-workflow
缺项：真实自行配置页面、两独立专业模型工作/实际证据、真实只读执行及交付 E 缺。

## M17-A079 禅道及其它排除范围不新增 — PARTIAL (I/E)
判据：仅一套官方内置软件研发团队，不额外预置其他官方团队/备用 Bot；不把历史禅道场景作为新增 M17 可执行模板或验收门，无未经许可外部读写/部署/独立编排；旧产品已合法能力按既有授权保留
- 1) 查官方模板及项目启动入口/工具配置：PARTIAL；实际唯一官方六岗模板和可配置团队；Host 操作清单。 证据：foundation, phase1-workflow
- 2) 试未经本期授权以负责人计划调用禅道写读/发布能力：PARTIAL；对受管 actor 只提交 inert 禁止名的本地负例，不调用真实禅道/外部。 证据：phase1-workflow
- 3) 检查实际 Host 权限拒绝和无正式外部请求：PARTIAL；实际 BotHostTools.call 拒绝非登记受管操作，受控普通委派 callback 调用数0、外部0。 证据：phase1-workflow
- 4) 验证旧普通任务原有已合法入口不受新 Bot 规则误删：PARTIAL；独立普通 M14 row 路由历史方法保留（委派 adapter 受控），M16现有普通/定时队列回归。 证据：phase1-workflow, workspace-ordinary
缺项：App 真实启动配置/旧普通外部合法既有入口未实际点击或连接；E缺。

## M17-A080 群工作四板块与任务历史真实绑定 — PARTIAL (I/E)
判据：四板块映射其真实 Work，计划含整体阶段/依赖/进度、任务列真实已派具体实例；单次无多历史切换，多次保留全部 Attempt；交接/源会话/证据顺序及归属准确，不维护第二套业务账
- 1) 在群聚焦某 Work 展开计划/任务/成员/成果：PARTIAL；真实 SQLite W1/W2独立 WorkRun、计划及尝试/成员/成果服务；无打包App四板块。 证据：phase1-workflow
- 2) 打开实际任务详情，观察交接→原完整执行→成果：PARTIAL；实际 ExecutionController 注册的可信 IPC 路由返回精确 handoff 和 M14原始 timeline/turn。 证据：phase1-workflow
- 3) 切单次/多次历史及当前审核证据：PARTIAL；V1→V2同 child 两原 Attempt 与两个真实审核收据，旧 V1 STALE/历史FAIL、V2复审PASS；未 UI 历史切换。 证据：phase1-workflow
- 4) 聚焦另一 Work 并从原任务进入同一记录：PARTIAL；切 exact W2 scope 后0尝试/成果，W1原件不可串读，原 M14 task/turn不变。 证据：phase1-workflow
缺项：真实 UI 群四块/任务详情/切换、真实角色和实际截图/原生样本 E 缺。

## M17-A081 原文件面板、历史成果及实际权限 — PARTIAL (I/E/S)
判据：复用原文件树/原权限服务，引用绑定真实 Work/当前或明确历史 Artifact 版本，不跨项目、不因历史引入新权限；侧栏布局/主题/树行为按M18实体验收；切换不改变后台任务
- 1) 原任务与群分别用原右侧按钮打开 FileWorkspacePanel：PARTIAL；现有 M14 FileSourceResolver 真实 task/worktree与项目独立；无原 UI 按钮。 证据：foundation
- 2) 从群/成果打开当前文件及有权历史引用，实际浏览、筛选与打开：PARTIAL；真实 ExecutionController按原版本ref读取V1/V2原字节、准确历史/当前；非 FileWorkspacePanel UI。 证据：phase1-workflow
- 3) 切工作或撤权，尝试旧来源访问：PARTIAL；切 exact W2 scope 后旧 W1不可读，非可信sender拒绝；native 文件权限撤回未实际。 证据：phase1-workflow
- 4) 核文件服务/真实 path、历史 version 和工作目录：PARTIAL；实际 immutable SHA/物理私有文件、原 M14 task source/no project fallback；native FileService因 SMARTDD_AUTHORITY_BROKER 未提供整文件 skip。 证据：foundation, phase1-workflow
缺项：真实 App 文件按钮/面板与真实 native lease/撤权 S/E。

## M17-A082 原浏览器、差异及 PTY 实际绑定 — PARTIAL (I/E/S)
判据：群沿用原按钮及面板/服务，不新建第二浏览器/引擎/终端；文件、链接、diff、终端来源与实际工作/版本一致，跨项目/撤权拒绝，真实进程归属和退出只影响隔离目标
- 1) 从群实际成果链接打开原 BrowserWorkspace，核具体项目/Work/授权和真实页面：BLOCKED；未运行 loopback 浏览器，缺本机监听/真实 BrowserWorkspace E。 证据：
- 2) 切另一工作查看原差异视图与 actual integrated/历史版本：PARTIAL；原 M14+真实私有 Git registered worktree snapshot/Unicode diff完整原字节回归。 证据：workspace-ordinary
- 3) 使用原外侧终端实际启动获准 PTY，查 cwd/PID、切换与退出：BLOCKED；未创建真实 PTY，未操作日常实例/PID。 证据：
- 4) 撤权/关闭某目标并核其它工作原面板/进程：PARTIAL；FileSourceResolver M14 worktree源与另一项目分离；真实外侧终端/浏览器关闭与撤权未执行。 证据：foundation
缺项：loopback 浏览器/原面板、真实 Work 工具链、PTY/PID/隔离退出 E/S 缺。

## M17-A083 真实数据库迁移、回滚和兼容旧任务/定时 — PARTIAL (I/E/S)
判据：真实升级不丢旧 Task/会话/回执、未绑定普通任务不被虚构绑定；两版实际写权排他，不因旧连接还在就假定安全；失败保留原数据及可核恢复，既有队列/定时语义不退化；不新增未授权定时 Bot 产品入口
- 1) 记录源/备份SHA、原字段/owner及已有队列：PARTIAL；实际生产形状0043旧 schema 私有数据；独立真实SQLite WAL备份原哈希；并有 M16 0040 保留旧 provider/task。 证据：foundation
- 2) 用真实新构建迁移，注入提交前失败和新进程重开，核真实排他维护：PARTIAL；实际迁移 commit前故障/rollback、journal mirror失败后真DB receipt重开，维护状态与备份hash；真实旧两版本App未并发。 证据：foundation
- 3) 对成功迁移验证旧条目/原标识、旧启动防护、正常普通 task/已有定时受理继续/取消：PARTIAL；旧数据原标识保留，原M16普通/定时真实 accepted 先事务后 kick、原队列语义回归。 证据：foundation, workspace-ordinary
- 4) 验证失败回滚只适用于可证未产生新业务写入，若已接受保留事实：PARTIAL；真 journal拒绝修改备份、commit后保留新业务，原操作不假恢复。 证据：foundation
缺项：新/旧实际打包App双进程真实迁移和真实native/S/E，旧实际用户DB未使用，合成生产形状非用户真实备份。

## M17-A084 一个 Work 的准备/正式统一目录及真实接力 — PARTIAL (U/I/E)
判据：准备与正式阶段同一 workId 的唯一逻辑根，未确认无正式 Run/生产写；每个需要的交接和实际成果有类型、模板/正文、真实版本、输入、责任及验收；不同 Work 独立，不硬编码全员/全部文件；从准确 MD 输入可接力，宿主核后才推进，无第二引擎
- 1) 经理/产品在确认前实际准备需求稿/原型并交接，核真实 Work root、prepare 来源及无正式 Run：PARTIAL；真 draft 原 Work content owner/requirement file，真实 M14 preparation 绑定（synthetic native）；未确认0 WorkRun/节点，非法计划保留。 证据：phase1-workflow, workspace-ordinary
- 2) 用户确认具体版，正式接受后实际创建出分派单、技术/计划/研发/测试及交付所需模板：PARTIAL；原用户确认精确版本，实际同Work formal seal/原负责人 promote，派工 handoff在同 owner 根、原文件SHA一致。 证据：phase1-workflow
- 3) 在两个独立任务的实际会话，接收方仅从交接单及指定文件读取并提交当版，不粘贴全聊天：PARTIAL；真实本地 handoff读取、下一阶段输入 artifact 版本对账；非两实际native会话、未复制聊天。 证据：phase1-workflow
- 4) 另以简单/自建非研发工作按需选择 generic 等模板及普通问答：PARTIAL；实际 simple/自建非研发 generic、独立官方简单单节点；普通群消息不造Work。 证据：phase1-workflow, workspace-ordinary
- 5) 对账各 root/实际收据与独立工作：PARTIAL；同项目W2、跨项目W3不同owner，错Work精确读拒，原正式run唯一。 证据：phase1-workflow
缺项：实际负责人/产品准备与实际下游专业交接 E、实际原生文件投影缺。

## M17-A085 统一模板、不可变文件与旧版本失效 — PARTIAL (U/I/E)
判据：只有校验完整且真实身份/授权/当前引用一致的材料登记；缺件和错/伪造字段无通过，实际结构化证据不可替代；V2 新文件且 V1 字节/hash 原样、受影响旧审核及下游过期，历史可查，无关成果保留；固定当前入口只从权威记录更新，真实 ACL 生效、历史不覆盖；不得以同名或索引误取当前版
- 1) 从真实作者提交符合模板的文件与实际 Git/证据，核 canonical metadata 和 SHA-256：PARTIAL；真实 generic artifact canonical metadata 与原SHA、原作者/M14/源收据；非实现Git证。 证据：phase1-workflow
- 2) 依合同提交缺验收必填段、错误模板版本/类型、伪造作者、错输入版本或仅文本 PASS/虚假证据：PARTIAL；缺/额外必填段、错误 metadata、旧 review目标、其他Work/不可信读拒；全部模板种类/版本待另验。 证据：phase1-workflow
- 3) 合法作者修订、写新版本并提交：PARTIAL；原作者同Task新turn提交V2，V1/2不同真实文件，历史V1字节hash原样。 证据：phase1-workflow
- 4) 旧 V1 PASS、迟到评审/当前文件内容故障分别试下游：PARTIAL；V1 FAIL读取历史STALE、V2独立原评审PASS；实际私有V2文件损坏，读取及下游 reserve拒，恢复原精确字节才可继续。 证据：phase1-workflow
- 5) 合法合同换版时核同 binding 固定只读当前入口解析新版本及真实读取回执，尝试改写/重定向入口、旧/错 Work 读取；查看独立未受影响产物和 V1 历史：PARTIAL；实际RPC跨W拒；同binding当前入口重新读/ACL及合同换版真 native未跑。 证据：phase1-workflow
缺项：全部模板类型、实际Git验收、真正原生固定入口/ACL、完全正式E缺。

## 原始执行和资源

- foundation: stdout 4327602b3f3b5197763d696e8b67676a4177fd81269a71a382c087b9143188ce, vitest 215e3f31c29932b8676473414232d5988336433a4b57145d1b619a4a44586ea7; result d89057a5b35d00bb8577363015cae64d7b726c0b70a532011cb1150fffe5dade
- budget-method: stdout d521853dd1b9658941ed57aadb47276be9ba2be028754067c084e083060e193e, vitest 994dea1261b012021a545a3cef54943f6b9134d248d837a6d77ecd212887eb9d; result b1729e39c13fa5c390855104e30001ad2a4c96b40cee1c1dfe9e684342da20b2
- method-fixture-replay: stdout 4a5314263007a85b85094b406aa7ec605f5100b31667743af6e3b9b9b5148b4c, vitest ef70eeeebf6c2b3e4033ec2a2554aaa3b2f34acd8ff49d37e27991016e40abb1; result 5e70f7ea2af04c6ba8050437884fddfc9ef8842c1d8df28dac5d7c67055f0b8e
- workspace-ordinary: stdout 4db3d086ce81034de3eb5bb1fe43c9bf9640133825d5a726829fc332a69826f4, vitest bf1cb312cdbb183eb285dc7f0db38c5929675d3c3eb767dd58de2f1c5c7d3c78; result e286cebe2b4240654e0c5b05516c2471306bd30c5271043b33c000118ce0f476
- phase1-workflow: stdout ccde80224154e9cbf055068bd7b1360253f7dff1ebf96d04ccead0d369718236, vitest 73ccfb902ccfdf248df350d16fa7cf6e538f6c3eae463ecae9de71d81eaa0428; result e488b82c25215670d7a245be74a86f0775f391ffce911be2b94c265d239a9430
- 原 fixture 红及其同判据修正版本仍保留。
- 此阶段所有原进程句柄已结束，独立数据库由 afterEach 关闭；证据保留。
