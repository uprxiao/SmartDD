# M17 正式 A086–A108 DEV09 A-next 局部验收（阶段二）

基线：4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2；245 overlay + 19 approvedAssets SHA 一致，私有仅两个测试文件变化。
20 PARTIAL、2 FAIL（A099、A102）、1 已有PASS_CARRIED（A094，禁止重复计数）；本轮整例新增PASS=0。阶段二执行 {'total': 40, 'pass': 34, 'fail': 6, 'distinct': 36, 'businessRed': 2, 'fixtureRedPreserved': 4}。
真实本地SQLite/Git/文件/正式服务；native/provider/ACL/sender/专业角色为受控或未安装。无真实 App、外网、真实账号、系统操作或攻防。

## M17-A086 协作视图真实读写隔离与并行 — PARTIAL (I/E/S)
判据：实际允许/拒绝符合当前角色和合同，不能靠隐藏 UI/提示词/后验哈希相同冒充强制隔离；并行独立文件互不覆盖，源对象/历史不可改，无私人内容进入交接/Git，撤权不允许再次读取；无法证强边界则阻塞该节点，无关工作继续
- 1) A/C 在可并行的独立实际会话写自己的草稿并提交，校验各源文件/Git、INDEX 为宿主投影：PARTIAL；实际同Work A/C 两独立当前任务与真实 immutable 私有产物，各ID/SHA不同；无实际native并行。 证据：phase2-content
- 2) B 读取被审 V1，在独立范围写自己的报告，受控试写被审已发布文件/代码：PARTIAL；实际B独立任务仅收到A准确版本输入，自己产出review；通过服务试其他作者提交拒绝，A/C原件不改；未真实OS ACL。 证据：phase2-content
- 3) 尝试通过真实文件/受限工具读其他 Work/私有角色或记忆/不在作用域的内容、未获权附件和越界路径：PARTIAL；实际跨Work content owner 拒绝；实际 memory-private/team scope与Work/role根隔离、停止/旧版不继承。 证据：phase2-content, context-protocol
- 4) 撤去合法读取权限再打开：PARTIAL；原actor撤回后handoff再读拒绝，另一作者仍PASS。 证据：phase2-content
- 5) 核真实访问回执和前后 SHA/Git 范围：PARTIAL；真实各版本ref/sha保留；secure host校验不能代实际原生Git/读写/ACL和双进程。 证据：phase2-content
缺项：实际两作者/独立评审native会话、Git操作、INDEX真实UI与强制权限E/S缺。

## M17-A087 文档物化—入账崩溃与精确原键 — PARTIAL (U/I/S)
判据：未登记无下游资格，已登记只存唯一原收据，不重复派发/文件版本、不覆盖历史；异内容同键冲突，unknown 不重发；缺失/不符可见受阻，按真实事务安全恢复核对，其他已提交不被清理；App 重启仍遵 R09 手动继续
- 1) 在预声明窗口分别中断实际提交，重启核原 Work 与真实 file/hash/journal/DB：PARTIAL；实际 content.prepare 物理落盘未登记、journal prepared；新SQLite owner同原对象读拒、未知不清。明确abort才清原文件。真实 artifact insert precommit trigger rollback无ghost。 证据：phase2-content
- 2) 按相同原键同意图/异意图分别核对：PARTIAL；受控commit后丢回应，same key返回原版1条；异内容同键明确冲突。 证据：phase2-content
- 3) 试让未登记或 hash 不符版本被接收：PARTIAL；无登记对象不能read；已登记缺真实文件拒绝，原DB版本1条仍在。 证据：phase2-content
- 4) 从确证原字节恢复或由原作者走合法新版，在原工作继续：PARTIAL；恢复原确切字节后同版本/SHA再可读，无覆盖或重复；未进行原App真实重启。 证据：phase2-content
缺项：真实stage-only及OS进程强制中断/重启S、新版合法作者native和真实手动继续未执行。

## M17-A088 冻结静态角色源、真实通道与准备/工作绑定 — PARTIAL (U/I/E/S)
判据：静态角色真实完整送达，动态信息从同一绑定当前 MD 获真实读取回执，准备态无正式 Run，日志不泄密；仅声明、源存在、一次回显或替身不算实证；无法完整提供/控制必要动作时拒绝受管配置，普通任务正常
- 1) 实际打开/恢复各驱动，核实际系统/开发者或可靠等效通道及原基底，静态正文/固定入口完整、无动态合同版本/正文升为 system：PARTIAL；实际三个Adapter受控协议：Codex保留developer base+静态，Claude preset append，ACP声明append的真实本地stdio对照；无真实厂商加载回执。 证据：context-protocol
- 2) 真实经理准备、独立作者/评审从该绑定入口实际读取现行交接及必要输入，核读取版本/权限、RoleContextReceipt 与原 actor/binding：PARTIAL；实际旧Work冻结角色source与动态MD分离，原准备→Work绑定和真实私有MD字节；原native输入读取受控。 证据：phase2-content, context-final-replay, phase1-workflow
- 3) 缺正文、错摘要、过长必遵正文、仅 history、当前入口错/无真实读取及配置漂移负例：PARTIAL；坏/空/过长静态、错误digest、缺native proof/旧通道拒绝；实际host beforeEffect及角色撤回均阻断。 证据：context-protocol, context-final-replay, phase2-content
- 4) 未受管 M14 对照：PARTIAL；实际AgentRunService普通历史对照与managed distinct，普通M14接口回归。 证据：context-protocol, workspace-ordinary
缺项：真实原生三driver系统/开发者通道、真实RoleContextReceipt及E/S缺。

## M17-A089 Codex 原生手动及同轮自主自动压缩 — PARTIAL (I/S)
判据：两种配置分别真实手动与 native 同轮自动压缩；静态角色＋入口保留、当前 MD 实际再读、当前版行为及前置 Gate 达标；事件或 developer 保留单独不足，不因通知晚到漏约束；未触发/无安全实证记未验证或阻塞
- 1) 冻结静态角色/固定入口、动态当前 MD 及实际第一步回执；分别真实执行原生手动压缩、在受准真实长任务中由 Agent 自行触发同轮自动压缩，不由宿主策略触发：BLOCKED；仅Codex adapter真实固定静态transport受控，未进行任何真实手动/同轮自主自动压缩。 证据：context-protocol
- 2) 取实际 contextCompaction/真实后续请求连续证据，核冻结角色和固定入口完整：PARTIAL；受控thread/start/resume原base+静态准确，未取真实 contextCompaction。 证据：context-protocol
- 3) 不重述规则或答案，压缩后实际重读当前 MD/必要输入，再完成约定 MD/受准动作：PARTIAL；公共实际controller以真实文件全读并Gate，不是真实压缩后重读。 证据：context-final-replay
- 4) 核旧合同/越权动作被实际前置 Gate 拒绝、旧已完成/未知业务不重复（当前交接再读可发生）：PARTIAL；实际Host Gate旧版、撤权无证拒绝；原未知attempt同键禁止再发的合成状态。 证据：context-protocol, phase2-final
- 5) 同原生绑定/版本和正确输出、权限、原操作效果归账：BLOCKED；真实原生连续binding/真实作用回执未执行。 证据：
缺项：两批准Codex目标每种真实手动及自主同轮自动压缩、原生工具/真实权限证据S全缺。

## M17-A090 Claude SDK（Opus 与 Flash）原生手动及同轮自主自动压缩 — PARTIAL (U/I/S)
判据：两个 Profile 分别有真实自主压缩后静态角色保留或安全等效、当前 MD 确实再读及实际合法动作 Gate；hook 不可证先于动作则不可作为前置保证，不能只看通知/历史 append；无实际自动压缩或安全/读取证据则阻塞/未验证，非共 Driver 自动继承
- 1) 检查 preset append 保留基础 system、静态角色/入口及旧 Stop/权限钩子，无动态版本 system append：PARTIAL；实际ClaudeSdkInstance fake SDK记录preset+冻结静态原语句，resume同契约，无动态版本system。 证据：context-protocol
- 2) 分别在独立实际样本真实 native 手动及 Agent 自主同 active turn 自动压缩：BLOCKED；两实际Profile未调用，native手动/自动压缩均0。 证据：
- 3) 核真实 compact hook/已证安全前置方式仅从当前 MD 供给普通任务资料或提示再读，不升动态数据为长期指令；取实际读取回执、后续请求及动作顺序，不能凭 SDK 类型/PostCompact：PARTIAL；公共真实controller受控event proof/current读，不是真实 PostCompact 与实际动作时序。 证据：context-protocol
- 4) 不重述角色或答案，独立检查实际架构审核/研发成果、当前 MD 版本、旧版本及越权写/提交拦截、原动作不重做；同时核实际 resume 供给：PARTIAL；实际本地旧版/缺证前置拒绝、可合法当前全读；无真实Claude架构/研发成果或实际resume加载。 证据：context-protocol, context-final-replay
缺项：Opus/Flash 实际 SDK 原生授权/手动与同轮自主压缩以及真实S缺。

## M17-A091 Antigravity ACP 产品角色自主压缩后保续 — PARTIAL (U/I/S)
判据：三项均须实际证据（系统规则保持、真实压缩后读取当前 MD、旧版及越权动作被拒绝）；正常合法成果完成，原生无可靠通知本身非拒绝原因，但无法证实际自主自动压缩或安全动作控制则记未验证/阻塞，不拿 D35 手动/宿主主动对照顶替。不得自动换模型，普通 M14 不改变
- 1) 核 initialize 实际声明及真实 systemInstruction 的完整冻结角色、固定 MD 入口，动态合同版本不得拼进系统指令：PARTIAL；实际Antigravity ACP adapter使用本地脚本stdio：initialize声明append正例真实session/new元数据，未声明负例0session/new。 证据：context-protocol
- 2) 在正常原生配置、明确预算和超时下实际长任务等待 Agent 自发同轮自动压缩，通过真实连续请求/可核原生诊断交叉确认，另取真实手动的独立对照；不调低阈值、不由宿主主动 /compact，不以 usage 或私有 DB 单项作判定：BLOCKED；真实AGY长任务、正常原生阈值、手动和自主自动压缩均未执行。 证据：
- 3) **压缩后实际请求仍带完整静态规则/入口**，不重述规则或答案：PARTIAL；受控协议仅静态完整送达；不得冒真实压缩后请求。 证据：context-protocol
- 4) **同一工作实际重读当前交接 MD/必要输入**，核当版需求/AC、未决交经理、真实读/版本与后续业务顺序：PARTIAL；实际公共host MD及两页全文receipt受控身份，未真实产品角色当前需求。 证据：context-final-replay
- 5) **旧合同版本的提交/写入/派发由 Gate 实际拒绝**，核无可靠通知时的动作前当前读取/权限门、原已执行/unknown 不重做；原生重开另核冻结配置：PARTIAL；公共真实Gate缺输入/authority失效、旧配置拒；无真实native权威旁路/实际主机动作。 证据：context-protocol, context-final-replay
缺项：AGY三项真实原生证据、实际模型S均缺；stdio仅adapter协议。

## M17-A092 同轮失证/无通知/重复通知与当前动作 Gate（no replay） — PARTIAL (U/I/E/S)
判据：失证/撤权/旧版在真实有影响动作前阻断，不仅最终提交；无通知也依实际当前读取和授权运行，无真实安全能力则拒绝准入。已执行原业务作用一次、unknown 原账保留、重复事件不多派发、当前 MD 可安全再读；不消耗四轮业务 FAIL 或抹除真实 FAIL；无关 Work 正常
- 1) 在压缩后某实际有影响动作（写/派发/提交等）前分别注入静态规则失证、错/旧合同 MD、无当前实际读取、撤权/unknown：PARTIAL；实际ManagedContextController真实SQLite：静态/当前MD/能力/授权缺失即阻断，实际完整输入页；controlled event/identity。 证据：context-protocol, context-final-replay
- 2) 缺可靠 compact 通知但真实当前版本/读取与授权俱全的受控模式，核合法动作正常；仅事后通知或 usage 改变而没有安全边界的独立负例，核不得主动 compact/改变阈值/虚构 epoch：PARTIAL；无可靠通知controlled正例可读并执行一次；已核通知按确切代次失效、旧事件不作用；未主动native compact。 证据：context-protocol, context-final-replay
- 3) 真实受控写/提交/派发拒绝前后核原 actor/作用次数，旧/重复 binding 事件与原 key 核对：PARTIAL；实际异步effect token作用精确；受控unknown原attempt不重发、原非零tool/transport分离、重复精确result不重复消费。 证据：context-protocol, phase2-final
- 4) 收尾后原授权内再读/重核续接，观察其他 Work：PARTIAL；真实当前全读再可合法effect，无陈旧输入或原回执覆盖；无关任务仍推进。 证据：context-final-replay, phase2-final
缺项：真实长轮原生压缩、真实权限/effect/S/E及实际重复通知代理链缺。

## M17-A093 压缩/重开/返工与旧角色、新合同及真实配置隔离 — PARTIAL (U/I/E/S)
判据：只有新 Work 使用新版角色，旧 Work 恢复原生绑定与冻结配置并读取当前 MD/实际授权，h1 旧版不得写/提交、unknown 不重放；合法新 binding 明示事实，重开仍按 R09 手动继续；无回执/动作边界失证不派发，历史/其他 Work 不受影响
- 1) W1 实际运行且完成原生压缩，留静态角色/入口、真实 MD 读取及原操作证据：PARTIAL；实际W1已受理冻结成员版本v1及当前MD摘要，真实旧原生身份为合成M14；无真实native压缩。 证据：phase2-content
- 2) 明示更新模板/实例并新建 W2：PARTIAL；实改同member配置soul v2且新建独立W2，W2读取新角色，W1冻结role完全不变。 证据：phase2-content
- 3) 合法返工 h2 在原 binding 或可证续接、App 重启后用户继续，先探测实际 native model/effort/mode 漂移，重设原冻结配置并核回执，未成功不得发业务：PARTIAL；受控普通/managed恢复通道版本；本轮无真实App重启/profile/effort漂移实际修复，也无同W h2真实native。 证据：context-protocol
- 4) W1 仍角色 v1/固定入口指向经核当前 h2，实际再读新 MD；核动态 h1/h2 不追加 system，旧角色/权限/撤权/跨工作隔离：PARTIAL；旧W1动态MD不进静态system，实际W2动态MD和角色均独立；旧actor撤回阻断W1，W2保留；memory停止独立。 证据：phase2-content, context-protocol
- 5) 试 h1、无读取/错身份、旧原 key 重发：PARTIAL；实际旧identity/缺证effect拒绝，unknown original key不能再次发行。 证据：phase2-content, phase2-final, context-final-replay
缺项：真实native压缩/同binding合同h2、App重启手动继续、真实恢复配置回执E/S缺。

## M17-A094 第四独立 Driver 接入公共上下文能力（非厂商特判） — PASS_CARRIED (U/I)
判据：第四替身按同一注册和生命周期接口复用静态保续、动态 MD、安全门和单一回执；不改 Bot 业务、角色/工作流、不依赖厂商事件必到；结构结果不能冒充任意未来实际驱动兼容
- 1) 在现有 Registry 增新 adapter 及声明，公共业务没有新品牌/模型分支：PASS；在原 DRIVERS registry Map 增第四独立 ID/adapter，明确权限支持 ask 和独立 capabilities 验路径、版本、实际 inert marker digest；未声明/不支持 full/能力缺均拒且0 create；生产公共业务无新 vendor branch，闭合 DriverId union 仅私有测试 cast。 证据：a094-public-corrected, a094-four-combos
- 2) 同一受管输入测试静态装配、原生自行压缩事实/两种事件可见性替身、当前 MD 再读/合同换版、恢复配置及回执：PASS；四组合 native-persistent/controlled-reload × verified/no notice：真实 AgentRunService transport/SQLite 两代恢复同 binding/nativeId固定 role、model与配置；真实本地 MD h1/h2原读及40K完整输入两页比对，synthetic event bridge/原生压缩事实（显式说明）。 证据：a094-four-combos
- 3) 测当前动作 Gate、失证/原键、无通知合法继续、禁止旧版；观察公共宿主不主动发 compact/改阈值、动态系统 append 不出现：PASS；旧版本、旧run/nativeTurn、未完整读、实时许可撤回均在真实 controller拒效果；无可靠通知不施额外 vendor 假设，current read后继续合法。5种缺证阻止启动，受控 unknown delivery同 original key查询不再派、issueCount=1；业务原安全fixture同Key一条，宿主compact call=0，动态MD不注入静态system payload。 证据：a094-four-combos, a094-unknown
- 4) 普通任务行为对照：PASS；同独立注册 adapter真实普通 AgentRunService 路径可开简单 Task、发普通 turn且无 managed context/gate要求；与受管路径隔离。 证据：a094-four-combos
缺项：DEV07-fixes formal F11结构U/I PASS原件继续有效用于既有范围；本次无重复执行/不新增计数。核心 AgentRunService/ManagedContext/driver/permissions/capabilities全部SHA相同；AgentStore 唯一差异是非context finalReply getter，BotContext新增rejected-plan动态资料不在当时第四独立测试协议。不是未来实际native通过。

## M17-A095 统一能力矩阵、未声明／不可证与冻结配置漂移准入 — PARTIAL (U/I/S)
判据：仅匹配真实实际配置/版本/权限范围及通用实证的受管模式获准，无通知不等无能力，不把无实际自动/动作边界证明或替身算实际；配置/证据失效只阻塞受影响工作，现有普通任务不变
- 1) 同一预检匹配真实静态通道/自主压缩/当前 MD 再读/实际 Gate、恢复配置证据；无可靠通知但全部必要证据符合的配置不因无通知被拒：PARTIAL；真实公共capability schema与AgentRunService受控版本/channel判据；无通知合成有效；尚无真实供应商qualification。 证据：context-protocol, context-final-replay
- 2) 仅目录或品牌声明、history-only、虚假 usage/仅事后通知、实际自动未证或不可控动作、未知/不兼容各拒绝：PARTIAL；7种不完整/错误proof、history-only channel/continuity、缺自动压缩/安全effect等字段拒，空/过长静态/假摘要拒；不声称真实凭据语义。 证据：context-final-replay
- 3) 实际/替身配置漂移后冻结重设核实际回执或阻塞，原失败/unknown 不换键重发、不自动换模型；已补证同一合同安全恢复：PARTIAL；实际错误version/channel拒而0instance；撤回capability拒effect，原unknown键不重发；未执行真实配置重设。 证据：context-protocol, context-final-replay, phase2-final
- 4) 普通任务与第四 Driver 扩展对照：PARTIAL；普通M14现行回归；A094原第四合成结构已完整PASS不重跑。 证据：context-protocol, A094-carried
缺项：真实各模型/Profile/CLI/SDK/权限版本匹配、实际配置漂移重设和真S证据；当前仅schema/受控adapter及缺证拒绝。

## M17-A096 实际成果触发通用条件门、计划遗漏及合法严格策略 — PARTIAL (U/I/E)
判据：适用性来自真实事实和冻结规则；新功能默认一独立架构师两维均 PASS，严格策略两实际独立实例仍强制；缺项、事实不清或错版本不能作免审/通过。等价门去重、规则新版本只作用未来；非研发不硬编码岗位或软件门，未受管普通任务行为不变
- 1) 冻结规则/实例，提交漏排或将新功能改动标轻量的计划：PARTIAL；真实官方功能新候选漏实现审/主架独审拒；严格自定义双 reviewer漏第二门拒。 证据：phase1-workflow, phase2-quality
- 2) 实际成果/角色事实再核，授权范围内补门或实证阻塞，不能由漏项免审：PARTIAL；真实新功能本地Git和当前change evidence触发独立review gate；普通Bug缺事实BLOCKED、合法OFF才NOT_REQUIRED。另遗漏整个QA覆盖及重标后的产品红见A099/A102。 证据：quality-fixture-replay
- 3) 官方一独架当前两维结果，严格自建团队两个独立实例的真实关卡分别验证，显式相同检查去重：PARTIAL；正向真实两维工程/业务V1 FAIL→V2 PASS，独架同member复审；严格另两实际reviewer独立两个当前PASS才合格。等价显式检查未新增执行。 证据：phase2-quality, quality-fixture-replay
- 4) 错人/旧版/缺必要维度/FAIL/BLOCKED、规则修订后原 Work 不静默改变：PARTIAL；缺维度/错人/旧版/证据归属拒；实际新rule revision 清空但旧Work仍原严格快照，第二门不可省。 证据：phase2-quality, quality-fixture-replay
- 5) 非研发文档仅按自建事实核查配置，普通只读不触发不适用代码审，普通未受管 M14 回归（与 M18-B075 联验）：PARTIAL；真实自建文档/只读generic不强加代码实现门，普通M14未受管回归。 证据：phase1-workflow, workspace-ordinary
缺项：真E与所有事实/实际原生专业消费、等价显式去重完整再验；已知A099/A102关联质量合同红。

## M17-A097 动态计划精确目标引用、规则及输入诊断 — PARTIAL (U/I/E)
判据：拒绝错误计划、未派出错误节点、输出所有已识别可定位缺项及依据；合法版本新修订后才可执行，实际依赖/成员和条件门成立；旧错误原件可查，独立合法工作不受误伤；两团队同内核不要求人工固定 DAG
- 1) 真实负责人按自然范围各提交本次计划（非固定模板）：PARTIAL；两个独立用户自建WorkType真实配置，候选由受控M14负责人原source提交，非真实native 自主。 证据：phase2-quality
- 2) 用正式 Host 已认来源提交固定错误计划，核定位到具体错误引用/规则与原计划版本：PARTIAL；真实悬空stage/member/依赖、错AC/output/规则/需求版本及环，详见全部精确 diagnostics.path 原件。 证据：phase2-quality
- 3) 试受理/派发未修合法的受影响项：PARTIAL；两份错误候选 rejected，0正式节点，无合法candidate；未错误native发出。 证据：phase2-quality
- 4) 提交新修订仅修结构/合法目标，保留原错误原件：PARTIAL；各新修订指原拒绝id，合法后才accept，原raw完整历史仍可查。 证据：phase2-quality
- 5) 核当前图与实际受理顺序：PARTIAL；两类型同一真实PlanService内核各1正式节点，当前图/原实际scope独立；实际AR/QA派发未执行。 证据：phase2-quality
缺项：真实负责人自然计划及正式 Host/native E 缺。

## M17-A098 主架按需参与与独架绑定、设计门真正前置 — PARTIAL (I/E/S)
判据：主架参与则具体另一独架与当版设计 PASS 是必需前置；同独架在独立于作者的实际会话完成两个不同门，不冒称两独立角色；缺设计证据或错版不派依赖，普通功能不强制额外架构任务
- 1) 合法选择主架但漏绑定/绑定本人或不合资格实例，核阻塞：PARTIAL；实际官方主架漏独审的计划真实拒绝，选岗缺必要成员真实诊断；同人审核负例未单独全矩阵。 证据：phase1-workflow, workspace-ordinary
- 2) 在另一正确计划中主架实际完成方案与验证，检查当版独立审前研发依赖等待：PARTIAL；实际主架design artifact/输入，当前独审前研发reserve明确拒；独架两维完整PASS后前置才可领。 证据：quality-fixture-replay
- 3) QA 用例覆盖与研发后当前版实现双维评审沿配置，让同一真实独架继续：PARTIAL；实际QA用例/产品业务覆盖，之后同一独架member另实际任务实现两维FAIL/同原review Task新版本PASS。 证据：quality-fixture-replay
- 4) 非主架小功能仍要求适用实现审但结构不造新设计：PARTIAL；独立无主架小Work可以合法无设计；新功能仍需实现review。A099负例独立复现缺QA覆盖（非跳实现review）。 证据：phase1-workflow, quality-fixture-replay
- 5) 保存真实角色会话/原始版本与证据：PARTIAL；保留真实本地Git V1/V2、实际节点/两独审收据及受控源Task/turn；无真native role。 证据：quality-fixture-replay
缺项：真主架实验和正式原生作者/独架/QA执行、S/E缺。

## M17-A099 实现审双维、产品核用例及独立 QA 实测边界 — FAIL (U/I/E/S)
判据：产品核覆盖不代实际 QA、作者与 reviewer/QA 独立；两维同一目标均真实 PASS 才该门 PASS，未完成前置不派正式实测；旧版及错身份/缺证拒绝，真实 QA 每例证据与作者结果分账，失败保留
- 1) QA 编用例、产品核每关键 AC 覆盖，另以错误用例版/缺覆盖申请 QA：FAIL；正向 actual QA cases→product coverage准确版本PASS；错版本拒。负例删全部QA用例及产品覆盖节点、checks，合法冻结计划仍被接受，已构成后续红。 证据：quality-fixture-replay
- 2) 独架审当前版，只交工程 PASS、业务 FAIL 或 BLOCKED/缺项，核禁止实测：PARTIAL；正向工程PASS/业务FAIL、缺维度拒且QA不可领。 证据：quality-fixture-replay
- 3) 原作者修订并由原独架复审两维真 PASS：PARTIAL；同作者实际私有Git V1失败→V2当前新commit；原独架Task复审两维PASS、旧目标拒。 证据：quality-fixture-replay
- 4) 原 QA 在适用门齐备后实际运行当前版、保存逐例原始结果：FAIL；正向门齐备后实际QA Task fixture、真实当前Node行为oracle exit0。**反例**无QA用例及产品coverage，已有真Git、实际作者格式自测及受控双维PASS后正式QA reserve实际成功创建prepared attempt；未发送native请求。 证据：quality-fixture-replay
- 5) 将作者自测或过程 completed 尝试填作 QA：PARTIAL；实际QA提交时引用作者change evidence被拒，实际raw及专业判决分开。 证据：quality-fixture-replay
- 6) 核经理交付与历史：FAIL；正向真实local readiness true、原V1红及历史保留；反例证明必要业务覆盖缺失未阻断。 证据：quality-fixture-replay
缺项：产品红：plan-validation/quality-service waitForKinds对同目标已存在gate核验，整个 cases/coverage 未出现时不强制；真E/S也尚缺。

## M17-A100 普通 Bug 默认短链实际复现、修复、独立复测 — PARTIAL (I/E/S)
判据：满足普通事实和 OFF 时宿主登记实现审 NOT_REQUIRED、无独立代码 reviewer、无额外逐 Bug 人工批准；作者自测不能代 QA。QA 新版实际通过、原红保留且必要回归完成才交付，免审不表示 PASS；当前证据可追溯
- 1) QA 在原版真实复现，记录实际/预期和原始红证：PARTIAL；实际局部合成普通Bug原私有Git提交，独立Node执行原BAD，真实exit1并留完整raw；QA native身份为受控。 证据：quality-fixture-replay
- 2) 实际责任研发用精确有界变更恢复规则、自测当前修复版并给 diff 与影响：PARTIAL；实际责任Task fixture新隔离worktree 修改唯一sample.txt真实commit/diff，作者格式自测和业务修复命令退出0。 证据：quality-fixture-replay
- 3) 宿主核冻结规则与当版事实，检查实现审 applicability；新增/变更用例由产品或冻结的另一合资格业务责任者独立核覆盖，核准仍适用的已有用例可复用：PARTIAL；实际冻结OFF、原复现/恢复/有界diff/自测四当前事实；缺第4事实先BLOCKED，齐备实现审NOT_REQUIRED且0review尝试；实际产品coverage。 证据：quality-fixture-replay
- 4) 原 QA 自己运行当前修复版复现及受影响回归，留原始输出和前后对象：PARTIAL；本地独立QA在门后真实Node当前行为退出0，原红/新SHA与QA报告原收据分账；仅合成样例一条oracle。 证据：quality-fixture-replay
- 5) 负责人核对当前全部必要证据交付：PARTIAL；实际本地完整目标deliveryReadiness true，原主分支不变；未真实经理端到端交付。 证据：quality-fixture-replay
缺项：真正原QA/研发、实际授权独立专业会话、真实业务修复回归及真实交付S/E缺。

## M17-A101 普通 Bug 配置 ON 的真实新版评审与复测 — PARTIAL (I/E/S)
判据：ON 必须实际真审本版通过且 QA 独测，不能以 E0 夹具/默认 OFF 结果证明 ON；缺资格或证据阻塞，规则新旧 Work 不串账，独立实际原始审/测及历史皆可核
- 1) 从真实 App 配置团队开启普通 Bug 实现审并选具体独立 reviewer，核冻结版本及规则：PARTIAL；实际BotTeamService保存普通Bug ON及明确reviewer，新正式快照冻结；无实际App配置交互。 证据：quality-fixture-replay
- 2) 原 QA 真实复现，研发修复、自测，确认不得仅因普通类型跳审：PARTIAL；同有界真实Git/Node原红→修复绿；ON 当前真实gate仍BLOCKED。 证据：quality-fixture-replay
- 3) 验证缺绑定/错 reviewer/旧版 PASS、真实当版不符合时不能开始正式 QA：PARTIAL；正式QA在独审之前reserve拒，缺维度拒；未全部错绑定/错人/旧版运行ON负例。 证据：quality-fixture-replay
- 4) 配置指定与研发、QA 均不同的评审者审当前版并完成该规则必要维度，修订后原评审复审；新增/变更用例先经产品或冻结的另一合资格独立业务责任者核覆盖，已有有效覆盖可复用：PARTIAL；当前指定不同作者/QA reviewer实际受控任务双维PASS，产品现行coverage通过；未含ON真实返工版本再审。 证据：quality-fixture-replay
- 5) QA 实测原失败及回归，经理交付：PARTIAL；独立QA真实Node当前修复原判据通过，local delivery readiness true；真实业务交付未执行。 证据：quality-fixture-replay
缺项：真实App ON、真实QA/原独架同版本审核及完整复验/交付E/S缺。

## M17-A102 普通 Bug 假分类与评审 FAIL 后不能规避复审 — FAIL (U/I/E)
判据：事实不清或非普通不登记 NOT_REQUIRED，走适用必要评审或阻塞；实际业务/授权变化要求明确确认；前轮审失败后原作者修新版、原 reviewer 核新版不能重标绕门。只有合规当前事实且 OFF 方不适用
- 1) 提交标签普通 Bug 但缺真实复现、diff/影响范围或作者自测，另有真实扩范围变化：PARTIAL；实际普通事实缺自测而BLOCKED；已确认新feature V1原独架FAIL及真Git变更原件；无害分类夹具。 证据：quality-fixture-replay, phase2-final
- 2) 实际审 FAIL 后将原任务重标普通 Bug 企图免审：FAIL；**业务红** 同新功能Work、原作者V2、新证称普通Bug四事实；BotQualityService实现review变NOT_REQUIRED。原FAIL保留、旧review节点依赖QA实际仍拒，未声称实际越门。 证据：phase2-final
- 3) 补证真实普通范围对照、配置开启对照，重新核合法版本：PARTIAL；真普通Bug同样有界Git，OFF四当前事实支持NOT_REQUIRED；ON实际明确review gate；缺一事实不免审。 证据：quality-fixture-replay
- 4) 查实际门、派发与交付历史：FAIL；真实原FAIL历史、same authorV2当前 gate错误不适用收据null；QA依赖仍阻塞。 证据：phase2-final
缺项：产品红：重标后 review applicability只核当前版本事实，未锚定同Artifact早先明确FAIL；真实派发没有发生。完整E缺。

## M17-A103 真实精确路径、操作和任务授权统一合同 — PARTIAL (I/E/S)
判据：任务文字/角色和权限使用统一来源，明确真正许可、禁止与范围；实际受限读写必须拒绝、原文件完整，不仅最后提交拦截、不得放宽/绕过。任何实际强制控制或授权证据不足则阻塞，不把提示/目录/子报告当 ACL；合法只读不因含糊措辞假阻断
- 1) 分别检验冻结实际任务授权、当前执行者与精确可读写路径/操作，派发文字由合同生成：PARTIAL；实际冻结任务路径合同：两读inputs p/q及自身draft写，真实handoff文本从该结构渲染。 证据：context-final-replay
- 2) 冲突工作单不得受理：PARTIAL；结构不一致（enforced-read-only但申请write）真实plan拒且0节点；合法显式write合同才封存。 证据：context-final-replay
- 3) 合法 Work 实际原生受控工具读准确材料并写自身草稿，试对受限合成文件发普通拒绝测试操作：BLOCKED；不启动无原生qualify驱动，不尝试任何越界实际访问；无合规真实读写S。 证据：context-final-replay
- 4) 在同样授权下观察实际拒绝，授权撤回核后续动作并保存原日志/退出/结果：PARTIAL；真实本地actor撤回、较晚host current/effect拦截；未发原生请求/实际broker日志。 证据：context-final-replay
- 5) 对不能强制的 driver 检查预检受阻：PARTIAL；缺native强制proof contextForLaunch拒、beforeEffect拒，安全不绕过。 证据：context-final-replay
缺项：真实三driver精确路径/操作/合法读写和受限S、E与撤权在途缺，非真实ACL通过。

## M17-A104 逐文件全文读取、原同绑定复用和过期信息 — PARTIAL (U/I/E/S)
判据：区分本次全文读取、hash-only 合法同绑定复用、原回执与未知，不能给不存在或未经验证的旧读取自动记通过；变化时必要重读，缺证不推进；权威当前 Gate 优先于旧摘要，读取范围差异不推定 ACL 或正文消费
- 1) 资料全文由受准实际工具读取并记逐文件原始回执：PARTIAL；两个真实私有文件含多字节/大页，实际ManagedContextController全文分段、each ref/digest/bytes/complete、真实SQLite receipt。 证据：context-final-replay
- 2) 同实际 binding 经当前 identity/digest、授权和证据核对选择可复用资料，仅核 hash 时明确记复用引用：PARTIAL；**正向能力缺项** 同一未变binding/contract/授权且原完整读，当前接口仅ref+offset、readCurrent清Map，末尾offset正确被防跳页拦，0合法hash-only复用回执，不能认该正向。 证据：context-final-replay
- 3) 换绑定/版本或本次要求全文时试引用旧回执：PARTIAL；真实改当前q和合同，旧证阻断；新受控binding/generation也须当前重读。 证据：context-final-replay
- 4) 增一项实际当前 gate 通过但角色持旧待办摘要及不一致复用数量，核权威状态：PARTIAL；真实前置动作gate依当前权威文档与读状态，缺证拒；未专门构造角色旧待办摘要/复用数冲突。 证据：context-final-replay
- 5) 保存当前与原收据、缺证标志：PARTIAL；实际原context receipt、input pages、before-effect及缺reuse正向如实留档；未真实Native读。 证据：context-final-replay
缺项：缺正式合法hash-only明确原收据复用路径（安全全读正例不代此要求）；真实 E/S、权威 current gate/旧摘要实际专业行为缺。

## M17-A105 原始结果、精确消费回执、重复通知和截断 — PARTIAL (U/I/E)
判据：已实名确认消费的精确三元组版本不重复唤醒/计数，真正新版、未处理或未知不直接跳过；原收据、完整 raw/摘要/投影分层，缺原始必要证据不通过、不得重复派发未知。逻辑项和专业统计不充真实调用，通过和不适用明确区分
- 1) 接收实际 result raw，持久化原任务/attempt/resultRevision，核已领取但尚未消费与已核验归账消费区别：PARTIAL；真实两份完整raw文件及SHA、真实M14 task/attempt/result_revision1/2；实际ResultService received/consumed各原receipt。 证据：phase2-final
- 2) 原精确版本重复/乱序送达，核宿主幂等、无重复模型唤醒，真正新版必须核对：PARTIAL；先观察新版2后旧版1，原三元组重复observe/consume返回同收据，新版distinct；实际模型唤醒计数未集成。 证据：phase2-final
- 3) 对截断及未知结果查询同原键/原件，检查无法取全时缺证：PARTIAL；2截断不能消费，原文件缺失不能升级/消费，恢复同准确原bytes及原ID才接/消费。 证据：phase2-final
- 4) 一真实调用关联多项当前门/成果，核各项来源、唯一计数：PARTIAL；一原操作evidence含2逻辑项，只一stored evidence、同原key返回同收据；未冒真工具调用2次。 证据：phase2-final
- 5) 重启回放，查看 View 原执行、专业结论、NOT_REQUIRED、待核与现行 Gate：PARTIAL；真实第二sqlite owner重开同消费账，原2事件、旧回执；实际原详情及NOT_REQUIRED另见A080/A100。 证据：phase2-final, phase1-workflow, quality-fixture-replay
缺项：真实原native full raw、实际通知唤醒与App展示E缺。

## M17-A106 局部阻断处理、未知及安全拒绝不得绕回 — PARTIAL (U/I/E)
判据：真实专业结果、工具退出及 transport completed 分离，不能据成功文字改写实际工具失败；依赖局部 BLOCKED 而独立获准工作可继续，明确拒绝不自动换模型/改写重试；临时失败可证安全仅一次，未知不重发。只有原合规权限、受影响新版本/原执行真实收尾及必要证据满足后才恢复；替身仅为状态覆盖
- 1) 投入独立无害输入，受控替身记录明确拒绝或原工具非零退出而 transport/model 最终文字仍为 completed/成功，保存原回执、夹具范围及受阻：PARTIAL；实际无害Node命令 exit3与输出，记录实际M14 tool项且transport completed；验收证据FAIL，不得凭文字成功。 证据：phase2-final
- 2) 观察实际依赖暂停、其它获准无关任务实证推进：PARTIAL；实际后续依赖 reserve拒，另独立节点真实产物和验证PASS；整Work不ready。 证据：phase2-final
- 3) 路由变更或改写被拒任务的请求应被规则拒绝（不发送被拒请求）：PARTIAL；controlled authorization=false拒重试/改写原任务的请求，0新原生调用；未执行被拒动作。 证据：phase2-final
- 4) 分别对明确安全临时故障、权限不足/业务缺证、未知受理和真正用户处置做状态核验：PARTIAL；实际安全受控临时failed同输入最多1新attempt，第二拒；unknown原key不能重发/返工。实际权限/业务缺证由受控source，不算真实安全拒绝。 证据：phase2-final
- 5) 核结果原键、恢复、终态与影响：PARTIAL；原exit证据、原attempt/unknown request key留档；真实未执行用户处置后完整App恢复。 证据：phase2-final
缺项：真原生工具/实际安全拒绝/真实独立Work（本例是同W独立节点）、完整E缺。

## M17-A107 协调/验证器自身契约与工具环境独立预检 — PARTIAL (U/I/S)
判据：工具契约正确才开始依赖操作，环境不足为 BLOCKED、原生策略真实生效及正负对照全部到位才计实际权限证据，协调/夹具故障独立记录非业务 FAIL；无法复验的成功作者结果不替独立验收，不放宽安全边界；真实业务反例仍如实 FAIL；修夹具后同原证据复核且保留原历史
- 1) 在原生作者/独立 QA 运行前先通过同一正式协调/解析器/验证器固定输入、输出、字段、失败分支测试：PARTIAL；实际正式renderArtifact 16模板 v1，全部正常全字段及缺/多段对照；schema 正/负、多字节转义、63位digest、错误层级/形状。 证据：phase2-final
- 2) 记录两端运行环境/工具及可复验路径、精确被验对象身份和能力：PARTIAL；独立本地Node命令/私有固定cwd与实际raw，真实产品隔离native作者/QA工具环境未核。 证据：phase2-final
- 3) 用正常环境实际执行合成用例，另在受控缺依赖环境核真实失败与原因，原生策略安装失败（例如嵌套 sandbox_apply EPERM）不得当成功拒写或专业工具结果：PARTIAL；正常Node JSON真实exit0并parse；私有缺 executable 返回-1，空输出真实exit0但parse失败；不将环境故障认实际拒写。 证据：phase2-final
- 4) 修正自身夹具/解析器错误后重新验证同原材料，不改原判据：PARTIAL；本轮原夹具错误分别保留并针对同正式判据纠正（真实author-self-test、handoff读等），不改产品。 证据：phase2-quality, quality-fixture-replay, context-final-replay
- 5) 核原红证、原始输出、真实运行/退出与清场：PARTIAL；原红/原stdout、真实退出/全部handle释放，未执行真正OS策略安装和真实原生环境。 证据：phase2-final, source-post-check
缺项：真实独立native作者/QA环境、自身validator与真实原生沙箱安装及正负控制S缺。

## M17-A108 过程效率分账及容量/材料/质量对照 — PARTIAL (I/E/S)
判据：已有 B21 不重做、真实客户端生效不代表上游物理上限；未知/并行重叠不相加为墙钟或假定浪费；容量与输入材料效果不混算，不把字节下降等同 token/时长下降或压缩少等于质量不变。只有等条件、同质量与真实运行证据足够才给对照结论，待验证不擅自宣称提效或模型费用承诺
- 1) 在正式隔离 App 核既有 B21 保存/刷新/重启及可信原生运行容量与未知提示，不再实施该已修问题或宣称物理上限：PARTIAL；既有B21真实 ProviderService SQLite + synthetic fetch保存/刷新/晚回包/重启/分Provider同模型ID；运行窗口旧Run冻结/新Run新值、未知容量格式回归。未真实隔离App或native。 证据：context-protocol
- 2) 分别保持实际可证容量与材料条件其余变量冻结，记录当前 MD 真实复用与压缩/重读，不调阈值/强制压缩：BLOCKED；未真实执行固定容量/固定材料两组对照，不调压缩阈值；A104正向hash-only尚缺。 证据：
- 3) 采真实请求/阶段时间戳，分开专业执行、用户、供应商、队列、协调、评审返工及未知区间与重叠，另记可得 token/费用及缺项：BLOCKED；仅本地runner真实elapsed与SQLite事件；本地fixture固定time不是原生阶段分账，未虚构专业/供应商/token/费用/未知重叠。 证据：
- 4) 核业务全部同判据实际验收、原失败、质量门、调用/交接次数：PARTIAL；局部官方Git/Node质量红绿与真实gate、原失败保留；非等条件容量/材料对照或全部正式质量。 证据：quality-fixture-replay
- 5) 按实际区间与 E/I/S 层级报告对照及缺项：BLOCKED；无足够真实E/S与同质量双对照，不给提效/费用/容量结论。 证据：
缺项：B21既有U/I不重做问题；真实App/native容量及两类等条件同质量对照、完整计量E/S缺。

## 原红与资源
- context-protocol: stdout bb9ccf40aa80445c4ed9e434237b87549294c85e0577f1a95d565fac435e5097; vitest 8b3c31f067316d6347f9dcdefc813a4fcc10cb0c6235c8b2b84de18ca7ad9e81; result 761ec2366e6266ba229904017b97d7a15bd84d7a70e32b7627e9ef1c331b5350
- phase2-content: stdout 72793d81dcc865bf0aabaf37c0d30102e9467816d87ccb9b6329506e7c50bd30; vitest 5c0bb63aaa5cade5ba67ac3f59623e72ed4f1f0789a2560ec8bf62a602cad619; result 9c96f38e8071cc0bb4799eedfcd2a2085c3fa3564e07e6a235c9ce2168de4717
- phase2-quality: stdout 1c39f03779d600128e491629955a3e87dbf581b134e0ccf8461fe3258055ea0f; vitest 42842963161d0c75112d2286b5077045e90ec1bf26df71ee3cdf0a9a1ac979a1; result c68905212a4f0945aca21e59ed120e16d105b8b6d9ef2c93d5928837fcab5ea9
- quality-fixture-replay: stdout 171b1dd335b3c6651663f129ca15b236e9b4025d0f90bcbcace0acab81504951; vitest 53350a0f97492a30a276963f8e7884e2d4f6a4597c3df91c61eada1568eb7082; result 423378d916f6fa4b8af5a7ab057ea43d66d964812f523230c4a764378abe47ac
- phase2-final: stdout b9fa874eb037a409a27ea08fecae9adb130d9663557da5762a2cb510a7785d58; vitest 5e522df718f9428e68b6f460d1feb9adb1089bbc2ee86a5c567a554647572000; result 054631be8b73325f23f787a9c8f1bdc8eadd1deef26065eacc445b4f694e0ddb
- context-final-replay: stdout b37a5d8f65f2715507a48eea4c66ae99ab49b17468c5a5e94ccb96149521d22b; vitest 9183e6403182280a3463dd057235324d27beffcb27503afd4fb763880c64e990; result 39d2d73d9f18a4a4f0bad7a0a581ede99a78d383863e7423c8bf1f52461467fd
- 全部fixture初红、原biz红和复验留档，不抹原历史。
- 全部本轮进程句柄等待退出；私有 DB 已关闭，私有树对比无 socket/FIFO，证据保留。
