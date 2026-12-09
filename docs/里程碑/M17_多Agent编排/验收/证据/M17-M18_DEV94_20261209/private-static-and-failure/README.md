# M17 A066：DEV87 当前候选的本机真实 SDK 估算机制见证（全静态）

**本目录未启动任何 listener、原生 CLI、SDK query、App 或 provider 请求。没有此处的实际 native result 或估算值；不表示 A066、A065 或任一新正式用例通过。** Coordination/系统工具审批另行核；若已拒绝或实际沙箱无效，不使用本方案、代理、替代端口、真实用户目录或无沙箱运行。

## 1. 独立已锁的事实

- 新根 `/private/tmp/willyou-a066-dev87-client-estimate-static.6dtbCr`，DEV87 exact 363 源 overlay/批准资产；清单 SHA `581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95`。所有 363 已逐 SHA 复制，3 个相关未改的基底源码与冻结 HEAD 原件逐字节相同，13 条直接生产来源见 `source-continuity.json`。旧 DEV72 计划有 17 个静态原件完全不变；12 个运行目录全空，原静态 flags 否定一切 CLI/App/listener/model 请求，未获实际 OS policy 编译回执。`old-static-proof.json` 精确给出保留证据；不凭旧记录推断第三方未记历史。无旧运行数据、旧请求或凭据复制。
- 当前本机 SDK 0.3.321 真实包 21 文件和原静态封存完全一致；Installed declaration SHA `a770e964aa5ba76adf24f4927f5ba5bbd4113ab08ecda5a8ddc71f106d7f9487`，声明 `total_cost_usd`、`modelUsage`、`costBasis?: list|managed|unknown`、可选原 `result_index` 和用户 UUID 回显。Native CLI 实际普通文件 SHA `99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d`，路径为版本 2.1.334，**未实际 `--version`**，当前受限实际执行前必须验证。没有改变适配器/型号/价格/硬限。当前普通 CLI/SDK 见证不能替代已核 managed runtime/profile、受管 ACL 或真正收费。
- 这次静态 bundle 引用 DEV87 当前 `ClaudeClientEstimateObserver`、`verifyClaudeClientEstimate`、`matchesClaudeEstimatePredecessor`，直接消费真实 SDK result（若未来实际授权成功）；独立纯数值差分和生产 receipt 的 native session/各 prompt+result UUID、result_index、baseline、原 predecessor digest、正 USD estimate、token delta 必须相符。缺任何实际字段、明确价格依据为 unknown/unreported、非有限正金额、断序、权限/工具变化等均停止并保留原件；不人工补字段/模型/价格，不再发原输入。
- 固定 local endpoint 仍仅 `127.0.0.1:48683`，不使用3425或其它现有服务。新 synthetic placeholder 和新证明 nonce；原合成 token 数、固定文本回复、业务分类及严格次数不扩大。Server 不转发、不主动外连、不提供任何 cost 字段或 SDK result UUID，自己的正常连接测试只生成形式 `wy_ping` 回执，不执行任何 tool。Native 两条纯文本且工具/MCP/Skill/plugin 为空，严核实际 native init 的原 cwd/session/model/version/权限及 API key source（只记录环境变量来源名，不记录真实凭据）；意外 tool frame/请求即停止。
- `ProviderService.connect`、`AgentService.saveConfig`、`runtimeConnection`、`planAgentLaunch`、`materializeAgentPlan` 使用真实生产普通配置接口和隔离 DB；实际 future `providerId/configId/identityRevision` 与 model/endpoint/CLI/SDK、普通权限与固定无工具配置均保留。过程内临时随机加密密钥只保护本次占位 Key；不接触系统/日常凭据，不可用于此进程结束后的跨根 profile/secret 恢复。没有创建 managed qualification、正式 WorkRun/M14 Task 或预算发行。这个辅助 static witness 不是完整生产 AgentRun/M14 计量链，原 DEV76 受控的账本算法与真实 UI 仍有各自证据边界。

## 2. 不变的安全边界与执行前门

两份 deny-default Seatbelt 静态策略逐字对比旧根，仅换为本轮精准新根。`client.sb` 只许可确切本机 TCP 目标的 outbound，无其它端口、UDP、Unix socket、监听、额外实体或用户真实目录的内容读取；`server.sb` 只许可确切 loopback bind/inbound，原则上无 outbound。当前静态只核 shape，**不证明实际系统编译或强制性**。

实际执行由协调者另行明确核准并串行进行。先确认 exact owned endpoint 无原 holder、既有系统 managed policy 元数据仍不存在/未变；不能读取其内容、掩盖、删除或改变。如果实际工具不允许启动/编译候选策略、系统约束不可证或已拒绝，必须保持本见证未执行：不重设系统或应用安全开关，不换端口、代理或父路径，不在不受保护的模式下运行。原计划只包含针对本轮自造对象的防御性隔离正/负控；不探测公网、真实系统/第三方服务或真实业务文件。必须所有自有局部检查及继承到本轮 SDK runner 的同一 policy 都能真实核证后才允许 coordinator 决定是否执行唯一受限 CLI。本目录的程序均保留独立启动审批变量、精确身份、一次执行及不重试条件；静态 checksum 不等于审批。

计划中的后续阶段（本次**不运行**）：

1. 协调者核系统授权及本轮唯一私有 endpoint；`launch-server.py` 仅能启动本轮固定响应服务，需 `A066_SERVER_CONTROLLER_APPROVED=DEV87-A066-own-loopback-48683-no-external`。真正监听持有者身份单独核，任何异常立刻停。
2. 仅在确证第1步后，`network-preflight.py` 需要独立 `A066_PREFLIGHT_CONTROLLER_APPROVED=DEV87-A066-owned-denial-canaries-no-public-targets`；真实 OS 防御局部门必须通过；不运行任何 CLI/SDK/native。
3. **仅当第2步真实且另外授权时**（如果本次要物理同一 UUID 的预算链，需事先准备下方真实同配置预检；否则隔离 witness 只作机制部分证据），`launch-witness.py` 的 `A066_NATIVE_WITNESS_CONTROLLER_APPROVED=DEV87-A066-one-actual-local-sdk-after-real-network-preflight` 才可用于该独立 fixture；在实际真实 SDK runner 同进程再核 exact policy 和仅自有入口；实际 CLI `--version` 后正常普通 local ProviderService 配置/固定两合法文本，其它动作均禁。所有具体运行、停止和清场由协调者；无自动重试、无旧请求复发。部分或未知按原证保留。
4. 正常退出、无本轮 PID/port/holder/WAL 后，`verify-witness.py` 只读原关闭观察（不启动 native/App）。其通过也只证明**真实客户端估算机制对合成 token 输入**，实际 charge 仍 unknown，不证明真实远程模型、真实计费或完整 A066。

## 3. 精确 A066 原用例归属及未完成前置

原用例 F8 `一实际只报客户端估算的配置，另一有实际可兑现派发次数型规则` / U/I/E。F8允许真实原始 provider **或 driver** 计量，因此未来原生 actual SDK result 的当前 `costBasis` 和原数值可能成为客户端机制证据，而非实际远程模型用量/收费。DEV72/DEV74 已实证其他预算规则，但不能直接拼接成当前整例：

| 原判据 | 已存真实证据 | 本候选仍需的关联 |
|---|---|---|
| 硬金额/在途能力真实预检 | DEV72 实际 hard reject/noRun，DEV74 真 App 5/5 删除不了真实阻塞；DEV87 hard branch、独立 budget inspect、launch.inspect 对应代码字节证据（见 source-continuity） | 新实际 client-estimator Profile 未证。旧 E 使用 legacy 合成配置，没有本实际 SDK/CLI/provider/profile |
| 原受理拒绝，零新发行 | DEV72/74 真实拒收据、0新Run/调用/15安全0 | **必须以正向真实见证的同一个正常运行配置**（providerId/configId/model、实际 identityRevision 同一，或新 App 经正规配置真实建立的等价配置契约并精确证明）验证授权 Work 的当前生产预检。不可仅按相同 provider品牌/模型名拼证 |
| 有限派发次数可兑现 | DEV72 独立 I 4个真实宿主管理回合已归账、used4/reserved0；DEV74 真App 有限2的 budget verified、其它不合格门仍拒 | 原受管载体是受控文档，不冒真实 native/金额；独立对照即可，不重发既有任务 |
| UI 预算语义 | DEV74 真 UI 硬额拒，有限数可 verified，实际金额未知不记零；DEV76 当前估算/unknown 的原局部真UI | 协调者核当前生产 UI影响；优先在同一实际 local config 的独立新 App 做真实预算保存/预检/拒。不能用旧 legacy E 的身份代替实际估算配置 |

**必须另备的实际受理前置，不在本静态辅助 witness 中伪造。** 先有正规 `ProviderService` 形成的唯一实际配置、真实 SDK 正向估算回执。新的已确认 `BotWorkService` Work，`BotTeamService` 真实冻结具体成员模型为这个 config/profile ID 和同一 model，原正常合法计划候选（可使用协调者已认可的纯受控、非供应商的合法预置数据，但不能伪造当前 native qualification、M14 原生/Actor/计划来源、或手改数据库写假终态）。若没有合法候选，保留缺项，不制造假 plan key/digest。通过原真实 `BotBudgetService.savePolicy`／真实UI保存明确 USD1 硬要求，当前 `BotNativeQualification.launch` → `NativeDocumentWorkRuntime.launch.inspect` → `BotLaunchService.prepareWork`/`acceptWork` 实际预检同原键，仍允许真正独立其他权限/资格门 blocked。必须出现当前 budget 专项理由“当前实际执行端没有可核强制硬金额上限及在途金额证明；不能以客户端估算或次数保证最终费用封顶”，原唯一 `rejected/noRun` 及同原收据查询；不得调用可发新的 native/WorkRun/budget reservation。独立预算无新增 actual issue/task，保留源数据和历史，严格 no provider/native/credential changes。全链权威 receipts 校验 `profileId/model/provider/identityRevision`，配合 actual client-estimate receipt 同一来源/合同。当前实际预算拒绝无须准入任何受管 native or 工具。

若要求物理上完全同一个 config UUID，**先在实际 native observer 运行前准备同进程／同正常 App 的随后预检步骤**；不能在本辅助 witness 退出后复用不能解密的临时 cipher、复制 secret、写假资格或把旧E预检拼上去。现阶段只静态准备此证明和字段条件，尚未生成匹配此实际配置的合法计划/真实 App 预算回执；因此不宣称可立即整例通过。若无法同时做到精确归属、原前置和真实 OS 保护，本分支保持部分，A065 的实际批准模型/Work 计量仍不闭合。
