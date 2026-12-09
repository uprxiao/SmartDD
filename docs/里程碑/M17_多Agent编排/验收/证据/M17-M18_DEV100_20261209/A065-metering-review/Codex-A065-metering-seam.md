# Codex 计量 seam：按原回执补真正的可观察计量（只读设计，不增加授权）

## 1 · 精确目前事实与不作猜测的边界

- 当前 DEV99 冻结源码只支持真正 M14 `codex-app-server` 事件通道和普通能力发现。公开 `M17-M18_DEV99_20261209/native-directory/discovery/version.txt`: `codex-cli 0.173.0`，原成功 schema-generation 属于选定 Skill 协议。本轮未执行 CLI；公开已归档的 current version 证据并**不含该次全部 token 协议 schema**。下述结构由库内早期实际生成的公开 selected schema 和当前代码/正式 T2.0 合同推导设计，不能以此宣称当前版本已发真 token 请求或有原生受管资格。正式实现前应以当前被锁定 0.173.0 **实际生成的该 selected schema**再核 `threadId/turnId/last/total`（如尚未有公开归档则单独经授权静态、无账号/无 thread/无 turn/无外部的生成；本任务不执行）。不增加随版本臆测字段，不借研究证据算正式通过。
- 已归档实际生成的 `验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/identity-attempt-002/ThreadTokenUsageUpdatedNotification.json` SHA `aba4f6c7e4a19b2b842c08ee793b57000c07dafd57b922ad0d8e7c76609108c2`，JSON Schema required: `threadId:string`, `turnId:string`, `tokenUsage`. `tokenUsage` required `last`, `total` (`TokenUsageBreakdown`)，optional nullable `modelContextWindow`. Breakdown required `totalTokens,inputTokens,outputTokens,cachedInputTokens,reasoningOutputTokens`（int64），`cacheWriteInputTokens` optional/schema default 0。**没有 provider operation UUID、序号、complete/final usage 标记或金额/币种**。早期实际生成的 schema 的确切 CLI version 未归档在该收据中，不能通过日期猜成 0.173.0。只用于支持当前拟验证的字段合同。
- 已归档研究 `验收/证据/并行测试/M17-T19-20261203T070533Z-c5e497/usage/README.md` 和 `result-002.json` SHA `daf518637354b216137a4caab265d31e8890c6dcae83225235a51917983d1233`：其已核真实原生14回合，**同一 native turn 有多次 update**，例原 fresh thread同turn两帧：`last.totalTokens=(11307,12076)`、`total.totalTokens=(11307,23383)`；另一真实同thread后一个 turn，前序终态累计23409，两帧 `last=(12653,13290)`、`total=(36062,49352)`，原报告实际结束delta 25943=两last之和。14回合仅最终last合计184156，所有已观察last/研究 thread差额累计337226；这直接证明 `last` 不能冒整轮全部 token，也不能在每帧累计 `total` 后再叠加。研究本来明确只归最后last候选、`formalPassed=0`、非全量或账单；此处只用于字段/时序语义和算法反例，不计 A065 正式层。已见样本 `input+output=total`，缓存/思考字段与本计数交叠；未有当前全运行配置的普遍算式契约，不将各字段相加得出总数，也不把缺 `cacheWriteInputTokens` 当实际0。

## 2 · 当前生产最小缺口（无真实攻击/工具权限）

- `src/main/core/agent/drivers/codex-app-server.ts:337–363` 实际 `thread/start`/`thread/resume` 绑定 native thread；`turn/start` 的原响应 `turn.id` 与 `turn/started` 经 `markStarted` (376–384) 提供宿主 `clientInputId`↔真实 nativeTurnId。`onNotification` (387–409) 当前过滤无关或 child thread，向宿主发送原 `native` name/payload；L444–450由真实 `turn/completed` 映射本回合终态。进程 exit 的独立失败/中断路径也会产生 `turn.completed` (L130–132)，**不能**冒真实 native 成功终态。原生自行开始的回合可能没有宿主 `clientInputId`，不可当受管业务归账。
- `agent-run-service.ts:556–562` 仅从 `thread/tokenUsage/updated` 提取 `last.totalTokens` 和 `modelContextWindow`，绑定已确认 nativeId、记录 `binding.context_usage`（**不含 turnId 或完整 tokenUsage**）并 return。L896读取用于上下文窗，绝非 budget receipt。`turn.completed` L673–686 以 `store.turnsByNative(run.runId,e.nativeTurnId)` 找原 M14 turn，当前只给实际原、已started、exact nativeTurnId 的 Claude `clientEstimate`。同 nativeTurnId 多宿主辅助输入存在时不能对每条入账。
- `agent-store.ts:527–561` `turn.dispatching`/`turn.started` 与 `turn.ended` 真正持久；Claude 计量事件只在同一结束事务、精确原已开始身份时写 `turn.client-estimate-observed`，冲突另 append。`claude-client-estimate-ledger.ts` 从原 Run/Task/binding/generation、原调度/开始/终态 event seq验证、追踪 predecessor/冲突，非靠 model 自述。可复用这种 authority pattern，但 Codex 与 Claude 原生观察算法/事件不同，不伪装为 Claude `clientEstimate`。
- `m14-budget-authority.ts:51–99` `usage`/`uncertainUsage` 只读 Claude ledger；其它已知 issued-terminal 的量/钱 null。`shared/bot-admission.ts:23–31` 真实预算数值字段 `tokens,estimateMicros,chargedMicros,currency`，原 receipt/digest/outcome，`clientEstimate` optional 严格 Claude literal。`BotBudgetService.settle` (`budget-service.ts:170–218`) 已同原 receipt/hash 幂等，竞争异值追加 `budget-receipt-conflict` 一次并 throw，旧终结金额不可覆盖；`summary` L68–112 已排除 uncertain/冲突，只有同一原 operation 一次计入 Work/Attempt。无需改 `reserve`/authorization/hard-limit/发行、权限/资源、未知恢复等业务门。

## 3 · 建议最小计量模型（纯受权事件观察）

分两层：**原始 native 报告事实**（每个精确 current thread+turn 的 `last`/累计 `total` 元数据，保留已知/缺失/冲突）与 **已证可归属 token 差额**（一个原已发行 M14 operation，最多一个报告计量收据）。金额总为 unknown，订阅身份、Profile 与实际报告模型是来源，不是单价或账单。不将旧普通 `context_usage` 补造为历史 budget 证据。

### 3.1 严格证明身份

- 仅从真正已绑定 `CodexAppServerInstance` 的正常 native notification，Zod/typed canonical parser 要求非空 bounded `threadId`, `turnId`、`last`,`total`，必需数字为非负安全整数（JSON int64 若超JS安全整型范围则可核值unknown），可选 `cacheWriteInputTokens` 缺失保留缺失/null，不另推计量；无金额/文件/系统指令、无主动工具请求。未知字段不当真实能力证明，不把 schema 当 origin authentication。
- 宿主必须核对 `run.driverId==='codex-app-server'`, `run.bindingId`, `binding.native_confirmed_at`, 精确 `binding.native_id===payload.threadId`, `turn.run_id===run.runId`, `turn.native_turn_id===payload.turnId`, `turn.task_id===run.taskId`, 当前 `generation`, 原 `turn.dispatching` 与 `turn.started` 已持久且同原宿主 `clientInputId`, 和确切已发行 managed budget operation/claim/实际 frozen `profileId/model/effort`。确认原 `turn/completed` 自然 native 结果，而非退出 fallback、人造 terminal、计划标签、未开工。Native provider 本身无鉴权计费ID，`model`取确切原运行已确认模型；来源可展示实际 Profile 类型，但须标`driver reported native tokens`而非独立供应方账单。
- 先保存 `task/run/turn/binding/generation/nativeThreadId/nativeTurnId` 与实际 typed numeric counters、sample canonical digest、原接收 host event sequence/source ID。最好复用 `agent_events` 原权威流和原 SQLite 事务（无新业务执行器），新增细粒度 observation event 与终结 seal event；禁止直接由 Renderer/Agent 给 usage。消息在 `turn.started` 未持久前不猜归属；若待关联，最多保留 bounded 原观察，仅在原实际映射出现后可证当前关系，未证则unknown。本最小实现可直接保守不计任何先于原开始的消息。
- `turn/completed` typed optional evidence 只能由 `CodexAppServerInstance.onNotification` 中**同原 thread + turn** actual native success终态生成，不能从 process exit 辅助终态、尾文、未知或当前 `run`猜。`AgentRunService` 只消费**唯一原实际宿主主 turn**（同 Claude 原归属保护），`AgentStore.endTurn` 增加 typed tagged accounting union/optional Codex evidence，仍在原 ended 事务持久化。若同 nativeTurnId 因 steer/其它输入映射多原记录，确认原唯一预算发行/主 turn；不得向每条 M14 turn复制一次 usage，模糊则不计。普通 M14原context窗事件照常保留，不接入 Bot budget unless 真正有原受管发行。

### 3.2 `last`/`total` 差额与缺证规则

- `last` 是原 native 最新一次 model usage 样本（研究实际两次同turn更新），应保留为**样本诊断**，不能把最后 `last` 宣称完整一次 M14 turn。`total` 是同线程 native 所报告的累积值；不能把每个 update 的 total 相加，亦不能再加 last、缓存、reasoning。最小可核汇总是 **两个已验证同线程/同 generation 边界间的 reported cumulative delta**，绝不宣称独立账单/所有供应商token。
- 正常主线程同一真 original turn 的多帧属于正常更新，不是异值冲突。按原 host 接收顺序，先以 exact scoped payload digest 幂等过滤完全重复；同 turn 的合法累计向量要单调、不逆序，重复 total 但矛盾组件/`last` 原含义不明时保守标待核而不是加值。用报告的 `totalTokens` 作为总数，不堆叠属性；其它 breakdown 字段仅原样留并在确已定义/共同存在时校验单调。为了不把已知缺失中间帧当完整，可要求每个当前新累计增量与这次 `last.totalTokens` 恰合，跨 gap 或冲突立即 unknown，禁止猜测缺帧。若当前锁版本正式合同未证明这种精确增量适用，保留原样本诊断但不升级总量。
- 首轮：确切本宿主新创建 thread，非 resume，original start 后第一真 usage 的 cumulative counters 与当次 last 一致且没有模糊的未归属 native活动，允许从已证零报告基线开始；这不是凭空假定所有新线程零。后续：仅使用同实际 thread/binding/generation 的上一真实已终结且有效的 observation 累计端点；该原 endpoint 必须可追溯且无晚到/冲突。该 turn 每个观察与当前累计单调、合法递增、原 terminal，才将 `endTotalTokens - startTotalTokens` 正差作为 `reported thread delta`。若一次原结果没有权威 final usage标记，**明确只声称所观察到的准确 delta，不保证实际全量**；研究14条观察在 terminal前并不证明协议全局保证。无连续真实可核边界（resume/new generation、重置/压缩后计数回落、丢回执、错turn、空/缺样本、原不明活动、未知或未实际终态） → 原数值 null，不自动填0或使用最后任一个非空样本冒完整。
- 首个真实 resumed query/thread 的旧累计基线不可证，先记录它的原终态累计观察为候选新锚，不给当前轮正量；只有后续同一不中断 generation的确切原轮、终态已知且锚无冲突，才从这一可核端点计算后续报告差额。原旧回执不改、不重发。零或缺项只能按实际报告状态分列，不能作为“实际零消费”的推断。

### 3.3 晚到、重复与冲突

- `ThreadTokenUsageUpdatedNotification` 没有独立的 server event ID；不能把同 `turnId` 的所有非同值更新都算冲突，也不能拿新到达 host seq 当新的收费。以 `(runId,bindingId,generation,nativeThreadId,nativeTurnId,canonical sample digest)` 去重（同样原 numeric payload 只一份效果）；多个同原turn正常递增样本合法。原 terminal seal 保存 exact event seq 和 digest，引用全部独立原观察（有限大小溢出则unknown）。
- 终态后同 exact 原turn 的**完全相同样本**是重复，只返回/保留原历史、不增 intake/usage/计数。后来不同计量或原端点不一致，保存 append-only `turn.codex-token-usage-late-or-conflict` 与确切原证，当前量改为不可核视图而不是覆盖旧 `usage_json`；若原量已经未知，新到真实观测只保留诊断，不能在没有完整性+原权威回执证明时自动升级。不得附着在随后新主动 turn（即使同thread）。原 late 导致上游端点失证时，所有真正引用该旧端点的**同源差额**一起变待核；无关Work/其它generation不变。避免把现行 `BotBudgetService.settle` 的冲突机制当“自动修复”入口。
- provider/host 原操作是否发行、是否 actual terminal 与“计量未知”不同：确已发且已知 terminal 仍 `outcome:'issued-terminal'`，`tokens:null`；真正原操作未知继续 `outcome:'unknown'`，原预留/安全排空/禁止重发保持。晚到不使原尝试恢复或重发，不释放未知预算/资源。

## 4 · 最小接入方向与历史兼容

1. 新 `codex-thread-usage.ts` 纯 schema/normalizer（完整 bounded envelope；不变已有 native 入口）和 `codex-thread-usage-ledger.ts`（读取原持久 authority events / terminal seal / conflicts、same-generation predecessor trace），测试沿已存在 `claude-client-estimate` 边界。保留 `binding.context_usage` 既有上下文窗更新，不改普通路径/计量义务。若暂只支持已证观测最后last sample，要在单独 metadata明确 `last-only/incomplete`，**不进入可累计 `tokens`**。
2. `agent-run-service.ts` actual native update 处由原真实run守卫读写纯 numeric metadata；actual `turn.completed` typed evidence→AgentStore已有原结束事务（新增原权威事件，非独立执行副作用）。重复/晚到原消息只在确认 exact same original managed scope时保留相应事件；不主动调用被拒的工具或新原生/旧任务。
3. `src/shared/bot-admission.ts` 保持旧 `clientEstimate` 读法，additive **optional**独立 `codexUsage` provenance (`kind:'codex-reported-thread-delta-v1'`, `eventSeq`, `digest`, actual `nativeThreadId/nativeTurnId`, `baseline kind/previousDigest`, `status:known|unknown|conflicted`, `unit:'reported-thread-tokens'` 和明确 `coverage`). Raw `last`/`total` 位于原事件；只通过宿主权威读取，旧 JSON 不造新字段。`m14-budget-authority.usage` 仅在 actual `driver_id` 是 Codex 且 exact seal 合法可信时返回 `tokens`正报告差额，其余 null、`estimateMicros/chargedMicros/currency:null`；`uncertainUsage` 扩到原Codex事件/原摘要/前序/晚到冲突。同一预算operation仍一次，已有 `budget-service.settle` 原收据不可变、重复/冲突守卫和 `summary` 汇总继续。**不改 quote、verifyHardEnforcement、reserve、admission、security gate 或原 unknown 恢复**。
4. Work/Attempt 现有实际计量行（`work-group.tsx:351–361,507–511`）只增加明确来源/原 thread+turn/receipt 摘要和实际报告/缺项标签；不改变硬金额、次数预算、原许可和业务事件。原 `tokens` 含义书面区分 Codex reported-delta 与 Claude SDK recovered client tokens，绝不把 `total` diagnostic 或 `last-only` 两次加在一起；同原 operation 在 Work和Attempt展示为同源不同投影，不再累两遍。不同 provider 语义不同则来源区分，不能当统一收费单位。
5. 实际 0.173.0 新静态 schema 仍需 pinned source核正，新的 native usage真实源验证在已受权、真正当前已核适用的Profile/adapter场景做；不以当前只是普通 discovery、本地固定响应或未受管工具作为 M17 qualified。研发改动能使U/I合同完成，**不能**单独增加 A065 通过数。

## 5 · 可独立无外部/无桌面的最小 U/I 差额（待协调者批准实施，不在本轮运行）

| 层/测试 | 合法、纯本地合成事件输入 | 原实际产品必须出现的结果 |
| --- | --- | --- |
| U typed schema | 按被锁当前真实生成的 ThreadTokenUsageUpdate 结构：正确 exact threadId/turnId、必需数字，optional cacheWrite 缺；溢出 JS safe int、负数、缺 turnId、错误/未证 thread/模型、空/坏结构 | 合法只形成 typed numeric observation，无 prompt/tool；非可核数值 unknown；optional cache 不伪0；无一条真实货币/硬限 |
| U fresh + repeated | 受控固定数例第一真 turn `last=11,total=11`; 后 `last=12,total=23`; 重复相同两帧；第二同 thread+generation 以23为可核前序 `last=4,total=27`,`last=3,total=30` | 原两轮已证报告delta 23、7，Work合计30；不是最终last=12+3、也不是 Σ total 11+23+27+30。重复0新数量，Raw last/total 诊断保留，金额null |
| U missing/late/conflict | 首次 resume总量已有但无前序；错/提前turn，真实多帧 gap、回退/reset、overflow、缺终态、source跨 thread；同累计不同组件、旧端点晚到不同值及 exact重复 | 不猜零/不计部分或最后last当完整；已发行/原业务终态保持原身份；同旧原消息不影响新无关turn，原/依赖前序的视图待核并保存原receipt；exact duplicate不增加、只保存必要冲突一次 |
| I 实际生产 Host/M14/SQLite | 复用 DEV76/DEV99 已证受控 M14 的真 `AgentStore` 和真实 `BotBudgetService`、`M14ManagedTurnBudget`、`AgentRunService` event fixture（本机固定数字，只证生产路径，不是真实供方）；两受管原已发行 operation，同 exact run/native thread，真持久dispatch/start/end和 numeric observations；重复本地 settle，另冲突/late和无关独立Work；普通同thread未受管另对照 | 原 `turn.codex...` 观察/原seal 与真实 `turn.ended` 的事务/时序、一次原operation真实tokens、两级投影不重计；已知终态/未知 metering区别，旧usage JSON/digest不覆盖、晚到不能分给另turn、原conflict durable、另Work账不变、未知实际请求不新发、no fake hard money。原 issued/reservation/claim/admission/原native权限都不变；0供应商/原生工具。 |

若正向算法需要真实当前版本保证 `total` 的完整性而本机 schema只能提供字段，没有足够实际语义证据，先保守记录 raw and unknown，不为通过上述 controlled 数值测试宣称完整真实计量。U/I 实现是产品必要 seam，而不是 A065 正式真实层替代；待同期 genuine Work E/实际 source usage 才可最终入账。
