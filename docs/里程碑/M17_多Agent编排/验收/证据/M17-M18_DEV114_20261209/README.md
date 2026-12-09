# DEV114 · M17-A066 实际客户端货币估算与同实际 Profile 硬金额拒绝（2026-12-09）

基线 `feature/0.1.8` / `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`。延续 [DEV113](../M17-M18_DEV113_20261209/README.md) 与已批准 R1.0/T2.0/A2.0。当前 387 个批准源、Git 暂存、共享原型和原实包 `app.asar SHA256 edabe366869ecf6540cdb468a18de432e24c46c717565a418eb6d8691612c665` 全精确；本轮无产品源/原型改动，实际 I 使用同冻结源与原物理 native helper，未重新编包或安装。此前 1000 项相关回归证据不重复计数。[连续性](source/continuity.json)。

## 1. 先缩窄真实差额、不重复子测试

[独立 A](independent-a/review.md) 闭合原 DEV72/74/76/94/109/111 的逐层账及 A066 原合同：“一实际只报客户端估算的配置，另一有实际可兑现派发次数型规则”。已登录的 Codex 原真实 Token 回执不是客户端金额估算，不能替之；原真实 App 硬金额拒绝与次数 UI 已有，缺实际客户端估算配置，真实硬金额不承诺。
[独立 B](independent-b/review.md) 核 A090 原 Flash 的独立适用配置、历史 D34 样本、当前生产资格与 host hash；同 Driver/旧 Opus 资格不继承。Flash 历史实际 `deepseek-flash/max` 路线不能因 Key 环境存在或用户说订阅即假定实际账单/认证；DEV109 独立 App 系统钥匙串缺失真实安全拒绝仍保留，不重置日常或用不受证的认证替代。

## 2. 合法独立实际 Profile 和完整原生运输

只在用户已授权 Model Hub `claude-opus-5-5/high`、真实 Claude CLI 2.1.334 / SDK0.3.321 路线上执行。使用实际产品 ProviderService.connect（准确 wy_ping), AgentService 配置记录、runtimeConnection、resolveProfileLaunch/materializeAgentPlan、AgentRunService/AgentStore 和真 SDK、独立 HOME/userData/工作目录。真实上游 Key 仅窄 relay 从原已授权环境使用，未读出、未写入测试 Profile、未交 CLI；本机 Profile 只有随机纯合成 relay credential 的私有加密夹具，**不是实际 Electron safeStorage 或真实系统钥匙串验证**。工作目录空、textOnly/无原生工具，无日常账户、真实业务或项目资料。实际 SDK 只收本轮固定 synthetic label，原生请求的独立设备字段来自本轮私有生成、空账号且同原实际 session；只外发精确批准的合成原请求，匹配完整规范化摘要和实际 headers，不重发未知结果。

- **本机 v1**：[原生实际请求](actual/preflight/relay-state.json) / [真实 SDK 原结果](actual/preflight/driver-safe-result.json)。实际工具目录0，原始纯合成请求/原生已核身份；本地惰性 400 后真实列出3 native 请求，0上游。结果未知金额，不以0当费用。**本机 v2** [原守卫红](actual/preflight-v2/relay-state.json)：实际 user content 为字符串而非 block 数组，三请求保护拒；保留原失败。重构输入完整原摘要相符，以修正后的实际 predicate [重新验证](fixture/v2-actual-input-replay.json) 原两种正文与3种不同协议组合，0上游；[原许可条件10对照](fixture/relay-policy-preflight.json) 包括原未知/成功/其他会话不重发。
- **第一次真实独立 v1** [relay](actual/live/relay-state.json)：真实连接200（完整流）与首原生400均已明确终结，后续 3 本机 native 形状未通过原白名单、0 转发；[真实 SDK/原金额不可核](actual/live/driver-safe-result.json)，保留失败、原物理运行停止，不把连接成功当模型成功。
- 在此真实400后原生 SDK 实际移除了非必要重复的 per-turn output_config（原值与请求顶层 high 一致）及对应 beta，随后还有两个协商变化。使用实际原请求的完整摘要，独立确认原4个请求重构逐一等于记录的原摘要、同原角色/文本、实际顶层 effort high、0 tools、设备及原生会话；[原实际回退重放守卫14项](fixture/live-original-fallback-replay.json) 和 [第二实际严格传输合同](fixture/approved-native-contract-v2.json)。这是原生自己产生的新合法形状，**未修改 SDK 请求、角色正文、模型、推理档位或授权**；不据真实HTTP400猜供应商具体错误原因。
- **第二个新独立真实 v2** [原完整传输](actual/live-v2/relay-state.json)：实际连接200、首完整明确400、准确原生第二步 `native-no-per-turn-control` 200（完整 SSE message_stop）。无第三/第四步骤、无未知重发。两个实际样本总5外部 HTTP（2连接、2明确原生400、1实际成功原生生成）。relay 仅有限响应、未转发含真实凭据回显；原外部数据不归档。本次唯一实际成功原生 generation 得到固定合成结果，实际模型回执为 `claude-opus-5-5`、无工具调用。

## 3. 真实客户端估算、SQLite 原回合与同 Profile 的预检

[正式层 I 证据](actual/live-v2/driver-safe-result.json)：
- 原实际 Profile `ece7d55b-e9a8-4921-91f3-976709c070e5`、provider identityRevision 1、原观察摘要 `04c2abc18ff67f087b67e2613bbeebe871109d05d01f2fb65bd91bede8b72301`，原实际选择 Opus 5.5/high。原 SDK 成功 terminal，已核原 native session、turn/host dispatch/start/terminal、原 result_index 0 与原 prompt UUID。实际 SDK modelUsage：451 input + 15 output = **466 Token**，`costBasis=list`，客户端累计数字 0.002104 USD，与产品严格 ledger 通过实际 SQLite 的 fresh-query 差额收入一致：**2104 微美元（0.002104 USD）客户端估算**，非真实扣费，实际 charges 未知。未修改计量代码、定价规则、实际用量或 native 返回。
- 紧接着正常收尾原实际 SDK，再核同一个原已真实连接/生成的实际 Profile、providerRevision、原观测摘要，实际生产 BotWork/Plan/Budget/Launch/NativeDocumentWorkRuntime 预检。负例已有明确受控准备候选/actor；不以其冒实际受管原生资格或模型计划生成。实际 USD1 硬金额规则经原服务保存，原 `prepare` 明确 rejected，budget **blocked**：“不能以客户端估算或次数保证最终费用封顶”；同原键 accept 同拒绝收据、0新 agent task/turn/run、0 WorkRun/Attempt/Admission/BudgetOperation/native qualification。实际具体准备/候选及原拒绝键见 [原结果](actual/live-v2/driver-safe-result.json)。实际金额估算不授予实际硬金额、项目或原生权限；没有真实 Work 费用，不冒 A065 的同正式 Work/Attempt 链路。
- [物理结束](actual/physical-close.json)：四个本轮独立根的原 relay 正常退、实际 native process state stopped，DB quick/fk 下原运行0，精确监听/holder观察0。成功 v2 原 CLI 正常exit0；两个预检和第一次真实失败的 native exit1 是原已证精确失败的终态，不写正常0。仅保存安全投影，不归档原 DB、private HOME/rollout、设备标识或 auth 文件、raw 请求/响应、真实 Key、日常 App。

## 4. 正式合同分层复核

- 原 [DEV72](../M17-M18_DEV72_20261208/README.md) 有真实宿主预算门/次数型原业务回执 I；[DEV74](../M17-M18_DEV74_20261208/README.md) 已在真 App 完成五个 UI/受理前置观察：实际用户 USD1 硬额及原因、精确拒绝且0发行，独立有限次数2及 verified 状态、原回执不变；[DEV76](../M17-M18_DEV76_20261208/README.md) 旧实际 UI/宿主账估算和未知数分离，原数字是受控 SDK 样本。本轮补第一**实际**客户端估算及同实际配置拒绝；不重复这些实际已证 UI/次数层，也未新启 App。本轮两个独立审查对原 E 是否需要同物理Profile的评审结论和最终唯一账在下文。

- [独立闭库审核](independent-live/review.md) / [实际原候选、原 Profile/回合/事实摘要、原 receipt 与账](independent-live/independent-live-projection.json)：读取独立已关闭 synthetic DB 字节副本的明确安全字段，源/副本均原样、同原身份及回执精确核同，实际完整候选/executionFactsDigest存在（UI view未单列）。复核者曾持更严格“同一实际 Profile 在真 App”解释；复查原A2.0 §1与原四步骤，未发现另外明确独立行为判据未验，原普通E已核实际业务负向，保守意见保留于原报告，**不追认本轮实际 Profile曾在真App完成系统安全存储或登录**。
- [独立真 E / 当前源与分层等价复核](independent-e/evidence/a066-adjudication.json)，真实 DEV74 原 E 五项 observed-pass、当前真实 I 硬额拒绝 `budgetCheck` 与原 E 对应 `key,state,expected,actual,evidence` 完全一致（[协调者直接核](source/budget-exact-I-E-equivalence.json)）。实际冻结源中 LaunchPanel、BudgetEditor 原操作、预算后台判据、仅新增估算/未知显示和安全说明逐项连续性已核；现行真包相关U/I [4项](source/budget-regression-projection.json) 全通过、原DEV113相关1000项全绿。A2.0原文 I=实际服务/SQLite/必要真实原生模型，E=可追溯真App真实UI和真实后台，本例不包含S；真实 Profile 的当前来源/估算及准确同 Profile 业务拒绝在 I 验，真 App 的原用户操作/精确拒绝、次数与分账说明在既有 E 验。原真实 E 5步均核、不新增未经确认的同物理库/账号 E 要求，不以受控数字或旧legacy配置顶替本轮实际估算。
- 协调者按原完整合同裁决 **M17-A066 通过（原基线）**。第一组实际客户端估算不保证硬额，实际同 Profile 真实硬额拒绝 + 同键拒 + 0发行；对照原次数型真实宿主管理回合兑现；实际 UI 输入、预检说明和已知/未知分列均有原证。没有真实硬金额资格，不声称实际费用封顶或金额扣费；有全链实际硬限另按授权验收。A065 正式同 Work/Attempt 使用原真实模型账、真实当前角色资格、系统安全存储以及其它用例皆仍须各自正式验，不因 A066 通过继承。

## 5. 现场、唯一正式状态及后续

[正式联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账) 只增 A066 一整例；A005/A011/A065/A090 仅更新各自的新实证/原缺项。[计数](DEV114-ledger-totals.txt)，[187原合同核验](DEV114-refill.txt)。整体 **62/187（33.2%）**，M17 **40/108（37.0%）**，M18 **22/79（27.8%）**。122部分，3原阻塞。无需求、原型、用例范围/步骤修改。保持已确认全部正式目标和用户原隔离，日常 App 未使用、未安装、未提交或推送。

下一共同真实主线：A005 等原生资格。此前 DEV101 真原生首400之后原外部验收守卫明确报 `unverified-native-system-message`；其旧函数必须存在同顶层值的 per-turn 字段。当前真实SDK原明确400的合法后续形状已精确证实该字段可缺而实际 top-level high/原系统文本/合成用户文本/工具目录不变。隔离旧验收守卫候选 [实际原形状投影8项合规正负](fixture/managed-probe-guard-candidate.json) / [候选最小差异](fixture/managed-probe-guard-candidate.patch.txt)，仅将实际重复字段的缺省和原已核配对分别确认，错顶层/错原文字/错root/extra均拒。未改产品、未开展新的managed资格，不能推断 DEV101供应商具体失败原因。下一轮只在真实现行受管主机合规角色/真实准确当前工具范围、实际独立物理根及合成数据完整核证后，运行实际 Opus host-only 资格与 A005 原Work；不弱化权限、重试未知或使用日常真实凭据。本轮无需本人新操作。
