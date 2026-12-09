# DEV113-A · 本机确切桥进程、目录/业务票据边界独立实证（2026-12-09）

## 结论

DEV112 已真实观察 0.173.0 唯一逻辑 MCP server 在 native open/完整目录观察会有 2/2/3/4 次独立本机桥启动，工具调用均为 0。该事实与本轮 DEV112 原业务 bridge 真实受控试验共同表明：**原有真实单业务票据在首次合法桥进程启动/initialize 时就已被消费并真实绑定，目录查询不是零权能或零业务活动；不能直接让多 native 目录启动复用这一票据。** 不是发现任何未经证明的外部绕过，更不能以给每次目录一票据、换 PID、扩大授权、放行任意 native 进程等形式修复。

DEV113-A 私有目标只执行独立本机 synthetic 受控业务桥生命周期；未启动真实 Codex/App/模型/真实账户/外部网络或工具授权，未读取认证文件、日常 HOME 或系统 Keychain，未修改生产、Git 暂存、公共验收账。测试脚本采用未改的生产 bridge/runtime/broker/process ledger 和真实本机核 peer。这里不是 Codex 真 Work 资格，正式整例新增为 0。

## 1. 生产源码中的准确断点

| 源位置 | 既有行为与冲突 |
|---|---|
| core/applications/task-capability-launcher.ts:345–349,372,378–384 | Codex 在 native thread/open 前原一个 run.reserveBridge、arm、issue；唯一逻辑 server 的原 args 是 process.execPath + pinned mcp-bridge.cjs + --bootstrap + 同一路径。不同实际 native 目录进程可得到相同启动参数；代码未区分目录用途。 |
| bridge-runtime.ts:7–10、27–39；bridge-client.ts:8–16、28–41 | 先打开并核原一次票据文件（owner/mode/路径/文件身份），物理 unlink，立即 exchange；之后才建立 MCP Server 和 initialize/list。即使后续仅 request list，已先实际消费业务票据。 |
| private-broker.ts:54–107,149–159,198–225 | Host reserve/issue 一票据一个精确 bridgeId。exchange 核当前原 secret/expiry/claiming/实际 peer，消费后绑定唯一 socket+token；原 file 及 ticket 生命周期明确，不能扩成目录票据池。所有合规工具还必须重新 authenticate+checkBinding，当前权限和运行状态不是目录授权。 |
| agent-bridge-processes.ts:16–35；unix-peer-identity.ts:12–26 | 真实 kernel socket uid / peer executable / pid+birth / 原 native CLI ancestry 识别合法物理业务桥；未证明该进程是目录观察还是业务调用。不能把相同 ancestry、MCP 名字、clientInfo、ready 状态或任意本机同 UID 当真实动作身份。 |
| run-registry.ts:362–370、377–430、468–492 | 多桥容量上限是原可核生命周期/恢复，不是多目录授权。原 handle 固定 processId 及物理 PID/start，已有/unknown 不静默换；auth/停/释放按原真实状态。仅未消费且原 CLI 真停可释放未认领 armed 窗口。目录不能虚构 bridge active/exited/unclaimed。 |
| tool-service.ts:125–144；task-capability-launcher.ts:131–148 | tools/list 当前也进入原 run.withActivity，逐目录读会建立真实业务 activity。host-only additional BotHostTools.list 还走另一次 withActivity；真正调用保持现有原 Scope/Work Gate 等。 |
| runtime-registry.ts:15–65；resources/applications/definitions.mjs:5–6；scripts/applications/build-bundles.mjs:19,33 | M13 原 runtime whole manifest/owner/exact file SHA/type/mode 严格 pin，已发布应用拒换 runtime hash。新目录/直接 host-only 路径独立版本与有效投影，不改旧 CJS/包资源合同或标记新字节同 hash。 |
| bots/host-tools.ts:53–95,96–115；bots/native-profile-qualification.ts:原 verifyHostOnlyProjection | 现 Work/group host tool definitions 源自静态精确 schema/host-owned选择，与 Call 实际 actor/current gate 分层。旧已核 Claude effective projection 验证准确 runtime/bootstrap/reserved bridge row，应保留；新 Codex 资格和 direct route 若存在要独立实证，绝不跳过旧 authority。 |

## 2. 实际独立物理证据

环境：macOS arm64 私有 /private/tmp/wy113a.1Vn5n5；Electron 仅 ELECTRON_RUN_AS_NODE 运行业务测试 worker，不启动桌面 App。env -i 私有 HOME/TMP/cache，无供应商/外部 endpoint。完整 DEV112 source manifest SHA 52c1c4af7dcf07963a68643bd23f730924522bed71be9d10e2f7b48d776b91f5；私有源码/config/assets 存在的 367/387 项全 SHA 一致，差异0，另20项（NOTICE、官方角色文档等）未复制、非本次用例依赖，未使用。18核心源码/驱动前后 SHA 一致。不是完整生产包冻结。

保留旧错误路径：
- existing-physical.json：第一私有布局漏相对 plugins/zentao 模块，测试0；
- existing-physical-v2.json：补私有 plugin 源后仍漏内置标准资源，测试0；
- existing-physical-v3.json：补实际静态资源后两目标实测在默认沙箱本机 Unix socket listen EPERM，2失败/7未选，非产品拒绝；没有绕开或放宽 App 权限。
- existing-physical-v4-local-approved.json：依法仅本轮本机 Unix socket 的窄工具审批后，同现有两个合法测试2/2 passed，7未选择。真实 kernel peer provenance 正向（不消耗 stream、有准确 UID/PID/start/image/ancestry）以及现有合法嵌套真实桥 -> 原 CJS -> synthetic local approved tool 回执/退出正向。这个正对照确实调用本地合成工具，不是供应商/Work。

新增私有受控红用例 old-list-boundary-fixture.ts（未纳入生产）。只建立**一条合法原 synthetic business bridge**，真实 kernel ancestry，不测试未准第二 claimant、不复制票据、不发送任何 tools/call。原 runtime 真构建及 RuntimeRegistry.verify pin 通过：Manifest adc15d5422904ec27ee9216e702e8a05139f7a49085aca2774b29d6249ad7625，原 pin 相同；真正 CJS SHA 0e9755c239679c7065952570e0b2a1e94762adb87c0403f6a657db6a2b79e9f9。所有观察旧行为断言正常，关闭后最后新严格目录边界红1（actual三字段全 false）。

| 原真实阶段 | 本次票据存在 | 实际绑定 | Activity/Invocation/实际 tools/call |
| --- | --- | --- | --- |
| reserve 未 issue | 否 | 唯一 reserved bridge，PID空 | 0/0/0 |
| 原唯一 ticket arm + issue | 是 | 唯一 armed，PID空 | 0/0/0 |
| MCP initialize 已完成，任一 list/call 尚未发送 | **否，原件已消费** | **authenticated / 唯一 active bridge PID51244** | 0/0/0 |
| 同一合法原 peer，3次 tools/list | 否 | 同 PID/start 原绑定未变；每次2个合成定义 | **3**/0/0 |
| 正常原关闭 | 否 | CLI PID51241 和 bridge PID51244 真停；原 bridge exited / run stopped / supervisor无项 | 3结束/0/0 |

actual kernel peer uidMatches/sameEntry/ownedCliAncestorMatch 均 true，peer PID/start 与原 SQLite/监督登记精确同，原 broker 等待特定 bridgeId 的核证为 true。未调用 executor；无应用业务 invocation、无模型；所有实际业务活动最终 active0，SQLite quick_check ok，foreign key violations0，原 normal cleanup 已移除自身 DB。测试完成后额外仅 PID 的 ps 检查受工具沙箱 EPERM，明确未重复执行；仍有上述本次准确原生 helper stopped 证据，不称额外独立检查通过。

预期新 boundary: ticketIntactBeforeBusiness=true, noBusinessPeerBeforeActualTool=true, noBusinessActivityForCatalogue=true。观察三项均 false，原最终 desired equality 如预期 red。该红说明当前**目录与业务的耦合**，并不是向任意不合格进程发权能；没有试第二票据消费或授权规避。载入现有授权 synthetic 合法桥进行只 list 对照，不假称它是本产品实际 Codex directory child。一并引用 DEV112 真实多目录进程，而不是凭这一单桥挑错重试。

## 3. 生产最小修法的两个安全候选

### 3.1 独立惰性目录投影（如仍需 native MCP 目录）

- BotHostTools 静态定义是来源，群只两项，本次 frozen Work 才可选择它的 host-only 精确定义。单独读-only descriptor，从 host 可信源生成、版本/hash/精确同协议 schema/名称/注解固定并有物理资源审计；不含 user data、业务内容、secret、token、真实 account、业务票据或未授权能力。独立新投影资源和 effective launch digest，不动已发布 M13 runtime/pin 或普通 M14。
- 目录 runtime 的 initialize/list 在本私有内容上独立执行，不 connect/exchange 到原业务 broker、不调用实际工具、不进入 BusinessRun withActivity/usage，不消费/造原 bridge row 或 ticket。当前阶段若未建立真正业务路由，一切工具执行直接安全拒绝，不因目录就开资格。
- 真业务路径没有可验证目的身份前保持拒绝；若未来需要单一原 native 实际业务桥，只有 host 核实原 run/binding/generation、原 durable issue+真实当前 turn/actor/authority、准确物理 peer kernel provenance，能唯一选中原业务预约时，才可依现安全流程认证实际那一实例。不可把票据/secret放到所有同 native server 进程的共享 args/目录中，不按首次握手或 tools/list 发权，不能以 caller-supplied purpose、模型描述、any descendant 作为授权；未知无法核定时不发/不换键/不扩配票据。目录进程 cleanup 可以独立核自有身份，不冒充业务桥退出、活动或预算，也不误杀其它进程。
- 正式验收必须观察多实际独立目录进程（至少复现 DEV112 合法数量/多次 open/list），全部 tools/list 元数据正确、可证明原业务 reservation/ticket 未消费、原 business activity/invocation/process 无新增、未启用执行；随后若确有合法适配，再独立真原业务原回执/准确 peer 通过，重复列表/连接/重新打开无实际权限提升、原业务过程正确停止并保未知。

### 3.2 优先评估实际 native experimental dynamicTools 适配

协调者正独立验证 pinned 0.173.0 是否实际支持 thread 注册的官方实验 dynamicTools 及同一真实 app-server peer 的 item/tool/call 请求。若实际成立，原 MCP 目录多物理进程不再需要为 host-only tool route 产生业务 bridge。复用现有真实 native CLI owner/resource ledger 和原宿主 Work 业务 Gate，**不新增另一套业务票据**；这是比多进程授权更小的候选，不能先宣称协议/资格已证。

- 当前 codex-app-server.ts:27 REFUSED item/tool/call；680–694 在通用 raw native emit 后明确拒。普通、未核及其他配置保持拒绝，不能全局翻开。仅 host-owned 可信 exact registered definitions、独立获准的 pinned protocol 和实际 native route 成立时有新分支；未具实际资格继续只读或拒绝。
- 实际 native request 从真实同 peer 到达仍须核本 run/binding/generation/owner 当前生命周期、原主 native thread、真实原 turn、同 exact tool/schema/作用域和 native Call ID。markStarted 566–580、629 与 AgentRunService 原 durable turn receipt（617–618,原 dispatch）；若请求早于原始 native turn/host durable 绑定，保守等待有界真实确认或拒绝，不用 caller 字段创 native identity，不接未知 child/thread 或跨 Work。实际请求原参数/业务资料不进 generic raw diagnostic/archive。
- 当前真实 beforeNativeIssue 预算/资源/权限门仍在发行前，实际 call 通过原 runs.assertActive/withActivity 和 BotHostTools.actual + current/authorization / strict result receipt（不经任意 application adapter/通用权限口）。保持动作时序、取消/退出/账户/config 失效，未知收尾。相同本次真实 native call ID 与 exact payload digest 只归原动作，重复仅按可核原回执、不同 payload 冲突、unknown 查询原键，绝不重新执行（尤其当前入口重新读取会重置业务读取周期）。这些都需真 native identity 与 SQLite 原回执验证，并控制活动/错误/退出恢复。
- 新 direct route 实际没有商用 MCP bridge/ticket/peer，不应假借旧 Claude bootstrap verifier 或生成虚假 bridge row。新版本 capability/launch projection 必须证明无额外服务/真实 native MCP 完整目录和 scope（仍防 connector/ordinary/project tools），同实际 CLI/PID+owner ledger/原运行计划资源/真 tool definitions 的精确对应及 real current Gate。不可仅因某个原生列表为空、native dynamic tool 声明、一次回调成功就认为有原生物理 ACL。
- 独立真实合同：实际合法 native 同 thread/turn/call 结果与原 host receipt，未知/取消/重复/未发行/不同身份硬拒；同一真实冻结角色、固定当前入口与 exact dynamic definitions 真实正常初启和原绑定恢复；两批准型号实际原生手动和自然同轮自动压缩后，实际访问当前 MD、原 Gate 禁过期与越权，真实 OS/path ACL 另核。若无法证明 actual registration、per-call identity、模型路径、原生能力或硬边界，资格仍 unavailable。不是新一套模型/代理工具或扩大授权。

R03/R04/R06/R32/R33/R34/R35；A011/A072/A089/A095/A103；B006 当前只是前置。四层门继续严格区分本机受控机制验证、实际 native 目录、真实 Work 与正式系统权限/自主压缩。不增加任何整例通过。

## 4. 审查归档白名单

仅本 archive 目录明确文件：
- review.md、commands.md（此私有源码/实证结论与操作方式）
- source.sha256、source-verified.txt、dev112-baseline-check.json（源码 hash/清单核证）
- existing-physical.json、existing-physical-v2.json、existing-physical-v3.json、existing-physical-v4-local-approved.json（旧布局/环境红及真实正向）
- old-list-boundary-fixture.ts、old-list-boundary-red.json、old-list-observed.json（本次旧实现严格边界红）
- post-cleanup-physical.json（原真实 helper 安全终态及额外 ps 工具拒绝）
- archive-sha256.txt（上述文件 SHA-256）
各原 test report 已观察仅固定测试名称/错误分类/本机路径、合成限定/结果、无原票据或真实业务 payload；旧红 fixture 未读取 secret。不得复制整个私有根/repo/dependencies、构建输出、fixture 私有数据库、HOME/cache、原 broker ticket、认证/真实账号或日常日志。

