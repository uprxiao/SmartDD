# M17-A026 · 直接成员交接与真实派发／确认的最小安全设计（只读建议）

**不实施、不启动任何运行、不修改已确认需求／原型／共享源码／正式账。** 基于 DEV87 冻结 363 路径，源清单 `581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95`；本报告精确源码及旧夹具哈希见同目录 `source-evidence.json`。原 R29 和 A026 I/E 四步均保留，状态部分。首批仅考虑 F1 中已有授权的良性私有文本/文档合同；不把本地文档夹具冒真实软件或供应商、不增加原生文件、Shell、网络、Git 写权限。

## 1. 根因：业务直传意图与物理 M14 派发角色不是同一个概念

| 现行源码（DEV87） | 已有真实规则 / 缺口 |
|---|---|
| `attempt-service.ts:230–275` `checkSource` / `resolveInputs` | 当前 WorkRun 中实际上游节点本来可成为结构上的直接交接者；所有现行输入由宿主解析，必要依赖通过 `quality.dependencyReady`，精确当前产物/版本。**这只是结构与输入规则，不是原生派发授权。** |
| `attempt-service.ts:277–332` `reserve/prepare`；`:359–389` `beginDispatch/assertNativeIntent` | 真 Attempt/Handoff 会占当前节点、建立唯一原 key，真正派发者 `source_actor_id/task_id/run_id/turn_id` 贯穿 prepare→issue；旧/未知不能重发。不能拿逻辑提案直接调用这条有作用路径或把 completed A 冒实际派发者。 |
| `native-document-work.ts:269–300` `target`; `:302–325` `active/dispatchContract`; `:335–345` `authorize` | 当前真实 child 只有已派发/active 的原 Attempt 才可核资格和私有根；completed 后不可恢复为新的发起/写操作。当前 child 只可读取自己合同、提交产物、证据/独审及现行有限记忆建议；物理派发仍是根负责人。这个限制是安全边界，不去掉。 |
| `host-tools.ts:151–214` | 原 `wy_work_prepare_attempt/dispatch` 从当前真实 actor 经读取门、再核 exact Attempt，由 `DelegationService.delegateManaged` 走原 M14 parent。不能把 child 放进现行 dispatch action，即使其结构上是上游。 |
| `delegation-service.ts:266–293`, `:358–406` | M14 `caller` 必须是真正 active 当前 Run；子任务关系、原通知/结果归属都由实际 parent 决定。现有 `delegateManaged` 是内部调用，不提供一个“completed A 后代”或脱离 live 原 parent 的正式宿主调度入口。保留现有单层明确边界；必要时在 host-internal new delegation 入口补一次明确 root-only 前置防御（无新外部API）。 |
| `quality-service.ts:434–480` `dependencyReady` | B 作为指定独立复核者可在 A 作者实际收尾及自验后领取当版（自身未来独审尚未通过不妨碍领取）；普通 C 只有实际当前 A 的适用独审 PASS、全部真实依赖和原终态符合才可领取。不能另写“看到审核字样即派出”或用提交文字冒质量门。 |
| `work-runtime.ts:72–99`, `:367–424` | 实际 M14 结果通知提交后只唤醒原 authority reconciliation，保留原 terminal/admission/result 消费与质量刷新。`recover` 不自动发行；单人文档收口已有特定通知，不可泛化为给已结束的 A 开新回合。 |
| `admission-service.ts:74–145`, `:256–283` | B/C 原真实受理后再按实际当前冻结成员、质量依赖、资源/预算、stable FIFO、currentEffect 核资格；没有“提案时预占”的授权。 |
| `result-service.ts:124–155` | 结果读取归属是实际 dispatcher `source_actor_id/task_id`，当前宿主消费回执独立于实际派发者的合同确认。不要扩展 A 普通访问 B/C 全部原始会话或给已结束 A 伪造 confirmation。 |

真实现行业务：L 已受理并实际派 A；A 当前出稿／自验证据，结束、安全排空；现行 L 读实际原结果后可派独立 B，再由 L 按当前门派 C。真实 `DEV33a/DEV41` 已见这类中心派发文档流程；A026 缺的是 **A 自己提出精确直接交接，接收者得到同一已核当前版本并且真实 proposer/dispatcher/receiver/confirmation 角色可查**，不是要解除 child 非递归防护。

## 2. 确切最小数据提案（不具派发或业务作用授权）

新增一个狭窄数据动作 `propose-handoff`（宿主工具可命名 `wy_work_propose_handoff`），只在当前真正 active、已核本节点的受管成员 A 调用，经过现有 `BotHostTools.actual` → `ManagedContextController.withEffect` → `BotContextRuntime.authorize` / 当前真实 admission 及 private native scope 后执行。输入只由如下结构表达（示意，不是实施补丁）：

- `clientRequestId`，`targetNode`（现封存 node ref）；
- 本实际 A 节点已经正式提交的 `outputRefs[]`（`botArtifactRefSchema` 的已存在精确 artifactId/versionId/ordinal/digest + 原 outputKey），可选 `focusSections`（只选该不可变模板实际已有的合法段落键，表示交接说明重点）。
- 不接收 Work/Run/actor/member/profile/effort/workspace/路径/工具/命令/权限/新节点、自由 instructions 或结果 PASS 声明。直接向 B/C 沟通的初版表达为“由 A 提议把已提交且 B/C 在当前计划获准读取的确切 Vn／这些段落交接给具体 B/C”；需要专业文字说明时用 **A 自己已在当前合法成果中提交的准确段落引用**。宿主生成引用说明，当作数据、不升为 system/developer、不复制其他私有 role/记忆。若后续产品确实要无限制自由文本 peer chat，需单独确定内容、权限与审计规则；本方案不扩展。

提案验证：当前 A 的 `hostCurrentAttempt` / `verifyActorContract` 与 `artifacts.exact(runId,ref,true)` 共同核原 author/attempt/Task/Run/Turn/输出、实际不可变内容，源和目标节点属于同一当前封存计划；目标是具体已冻结不同 member，目标现 `dependencies` 明确含 A，且目标原 inputs 中真的有该 output ref（不是仅名字相同或任意依赖）；审核目标 B 必须为 plan 中针对这个 output 的实际指定独立 reviewer，C 为原明确普通下游。原则只核已存在合法 edge，不添加 edge、输入、规则或 scope。提案时可以是 A 已提交待实际终态状态，**不等于准备/派发/领取/独审通过**。

持久建议：新增一小张 `bot_handoff_proposals` 真主表（existing `bot_handoffs.attempt_id` 需要目标实际 Attempt，无法表示尚未受理的提案，不造假 Attempt）。仅保存：原 proposal id/key、client key/source scope/intent digest；实际 proposer A 的 member/revision/actor-binding/task/run/turn/sourceAttempt/node/冻结合同；WorkRun/plan/requirement/targetNode/targetMember/revision/contractDigest；精确 output refs + focus keys + digest；真实生成时间；nullable `linkedAttemptId`/linkedAt 或明确退役原因。`ready` 是宿主现算结果，不是可复用权限。固定逻辑 `proposalKey`（原 WorkRun/plan/sourceAttempt/targetNode）唯一；同原键同意图重复只回原收据；同原键异意图保留原事实；原 source version/contract 变化不重用旧权威。合法新源只能来自真实已获准的原新 Attempt，不为改说明重开 A。一个目标 node 仍由原 Attempt 唯一约束；多合法上游提案只可在首次实际 reserve 时按**确定的当前输入集合**一并链接，后来的提案保留历史，不覆盖已有交接、不追加新 child。可在现有 `bot_work_events` 用 `workEvent` 同事务登记 proposal-created、linked、stale/cancelled 等权威收据，不另建调度器。

## 3. 两种产品语义必须明确，不把 L 伪造为 A

**建议语义 1（最小、在当前 M14 边界可安全完成）：** A 是真实内容提案者／成员间直接交接者；宿主依原封存计划决定能否履行；L 是实际 M14 root dispatcher 与合同确认者。A 提案的准确材料直接随目的 B/C 的原 Handoff 交付，L 不改写、转述或自由换角色/目标，用户无需逐轮转述。L 仅在**已有**实际原 M14 child-result notification 的真实当前 turn 使用精确 proposal ID 履行根派发与后来合同确认，沿现有读取、admission、预算门，不创建多余负责人任务或 A 新回合。该实现虽没有经 L 人工转述专业内容，**仍存在 L 的真实宿主执行回合**；UI 明示这个责任，不称 A 实际进行了物理派发/之后的验收确认。只有用户对 R29“成员提出交接、不要求一律回负责人”的意图接受这一物理与业务层区别时，才按此方案实施。

**语义 2（如用户要求去掉任何 L 回合或 A 本人是真正合同派活/确认者）：** 现行 `target` 必须真实活动子尝试，`dependencyReady` 又要求 A 真实终态/排空后 B/C 才按合同领取。原 A completed 后不能继续作新业务；M14 `delegateManaged` 需要当前真实 parent Run/Turn；不存在“只凭已结束 A 提案、完全不经 L 的宿主正式兄弟派发入口”。因此无法安全同时满足“派发及随后验收都由 A”“A 不再活动”“B/C 在 A 完成后”“无 L 或其它实际确认者”。需要产品明确：是否认可宿主按预先冻结客观合同作为**明确不同的确认权威**，还是坚持另一个真实有权成员后来确认；若要纯宿主无 L live carrier 的兄弟派发，还需正式独立的 host-origin 受理/结果/预算/取消/恢复设计及授权评审。当前不要将 `source_actor_id` 冒作历史 A、不要绕 `caller`、不要唤醒 completed A、不要在新 host 调用中假造 Run/Turn。若不接受语义1，本轮保留设计和 A026 partial，不能靠实现字段名称偷换合同。

需要用户最终决定的**唯一语义问题**：直接交接是否允许 A 为真实提案者、材料直达 B/C，而由原负责人 L 作为可追溯物理派发者和合同确认者（原专业独审不变），或必须 A 自己承担后续派活/确认、完全不经 L？后一选择需先明确真实确认责任和安全生命周期，不在本轮擅自规定。不要让用户逐次批准节点或重新评审已确认范围。

## 4. 若采用语义1：准备、作用、真实回执和恢复边界

1. **A 提案:** 当前评审 B 与普通 C 两条不同原合法边，可在 A 当前成果封存后先提出。`context-runtime.ts:146–184` child 当前 metadata 只额外显示自己已提交输出相应的准确 `permittedHandoffTargets`（目标 ref/member/版本/目的/原输出 refs，无其它成员私有正文）；`authorize` 仅对当前 active child 新的数据动作放行。保持 `target`, `dispatchContract`, raw delegation、plan/applyPlan/prepare-attempt/dispatch 的 root-only 不变。提案事务只有新数据收据，无新 Attempt/Task/Run/admission/budget、无节点状态变化、无新通知。
2. **宿主判 readiness:** `work-runtime.reconcile` 仍先真实 source A 原 terminal/physical drain、result retention/实际消费、质量 refresh；只投影本提案可履行状态。B 使用现有 `quality.dependencyReady` 的指定独审分支（A 实际作者收尾/自验，不要求 B 自己尚未来得及给的未来 PASS）；C 用现行当前必要独审/其它依赖 gate，特别 B 只有明确真实 PASS + 原收尾才满足。源 UNKNOWN、旧版本、源未安全终态、已撤权、证据未核或实际 source/target 资格不可核均不履行；绝不从文字/提案当 PASS。是否已需要完整原始结果由现有 R29/Result authority 核真实原件，不用某个新提案放宽原缺证规则。
3. **真实 L 履行:** L 当前原 child-result 通知自然到了原已有队列；在其真实当前 context `current-runtime-state` 仅增加宿主只读 `readyHandoffProposals` descriptor，关联原 proposal、当前冻结目标/契约与可核状态，不提供其他路由。L 经过真实 current/required reads 使用狭窄 `prepare-proposed-handoff`（仅 proposal ID，不接收新 goal/instructions/profile/target），宿主在同一 `BotAttemptService.prepare` 原事务内用既有 `checkSource` root + `resolveInputs` 及身份/权限复核，依据原封存 target goal 生成固定指令/原 proposal 引用；原不可变 `renderHandoff` 增加真实 A 交接引用、原精确材料/段落键。实际 `bot_execution_attempts.source_*` 仍为 L 真 actor/task/run/turn；同事务记录 `proposal-linked`、actual target attempt、inputDigest/contractDigest、canonical handoff digest 与真实 source。原 `requestKey(run,plan,node,ordinal)` 不换，重复原提案只读原链接；target 已著一原 Attempt 就不造新 Attempt，不改已有 MD。`beginDispatch/assertNativeIntent` 对此链接复核当版提案/精确 refs、现行依赖门，之后沿原 `wy_work_dispatch`→`delegateManaged`→actual child accept。保持顶层 parent L，A/B/C 都为同级，不给 A 递归。
4. **真实接收:** B/C 的 `target`、原 admission/resources/budget/currentEffect 原样检查；它们实际 current-reading 读取 canonical Handoff 以及原准入 exact artifacts，Host `readHandoff` 的 delivered bytes、ManagedContext 实际 full-read/current binding receipts 分账。需要显式“接收确认”时，可只加一个 data-only `ack-proposed-handoff`（actual target 当前活跃 binding，只有 linked attempt/proposalRef，先按真实 required full-read，确认准确当前输入；不改变质量/身份/权限）。不要把 host 提供入口冒 B 读或专业审结。事实 `receiver=实际获准B/C` 并记具体 Task/Run/Turn/binding/原读取 receipt ID 与摘要。
5. **真实确认职责:** 原 `BotResultService.consume` 仍是宿主原终态消费，非 L 已验收。R29 要求真实 dispatch/合同确认，因此若语义1成立，L 在它**已有**原子任务结果通知的真实当前回合，核原结果/current actual gate 后用窄 structured `confirm-proposed-handoff-result`（仅 linked targetAttemptId+proposalId+actualResultReceiptId）保存真实 L actorBinding/task/currentRun/currentTurn；源必须与原实际 dispatcher 同一稳定根绑定，且真实当前合同/资料有效。Host 再核目标实际 terminal/drain、retained result/consumer、交接读取、精确 current quality/result，不接受模型上报码PASS/换人/伪 receipt。记录 review 已完成但实际 verdict FAIL 的客观区分：该审核任务执行事实完成不表示 A 通过；C 仍由真 PASS 门决定。目标 unknown/failed/未完整读或不同当前版本不能记交接合同完成。最后交付仍走现有 L `requestDelivery` 强制门；是否额外要求每个 linked 当前合同有明确 L 确认收据由语义决议实现，不能把宿主自动消费冒这个确认。不为完成确认而给 A 重新入队。
6. **停止、未知和恢复:** 不新增 `enqueueHost`，不调用/改变任何 wake/startup/pause 行为；只复用现有 M14 `result-${attemptId}` 已持久通知，当前实际 L 读时重新核 ready，事件只唤醒 projection/reconcile。如果实际结果到达前条件未齐、通知已读过或 L 不可用，proposal 等待现有合法继续/后续真实通知，不创建额外模型通知或替身父回合。`recover()` 只核原状态和原 receipt；未知原派发查询原 attempt/requestKey，绝不凭提案重发；重复 reconciliation 不产生新 child。Work 真实暂停/取消/需求确认变动、当前输出/独审版本失效均阻目标履行；原已链接未知保留。最小初版 proposal 严格固定原 plan revision，变版只保留历史、不当当前资格；无关源成果/已存在原合法工作继续按现行机制，不重开 A 或清旧记录。未来如必须跨无关 plan revision 复用原 proposal，另需现成精确执行等价（含 input/check refs）的宿主证明，不默认复用。正常受管原 gate 不被提案跳过。

**真实证据四层分开：** `(A proposer [source actual attempt/turn/receipt]) → (host readiness/adoption proof, 不等授权) → (L actual dispatcher [live current task/run/turn, original targetAttempt/request/delegation]) → (B/C actual target receipt + exact current data/read) → (L contract confirmation actual receipt + current objective quality; B actual independent review remains separate)`。不把 @注解当派发、不把 A 的提案当 L 的派发或反之、不把接收读取当确认/业务PASS。现有群任务细节和实际交接 Markdown 即可显示原来源、收件/确认，不增加公共编排器。

## 5. 生产最小变更方向（协调者后续决定；本次无代码）

- `src/shared/bot-execution.ts`：严格 proposal/ack/adopt/confirmation 的数据 contract；schema exact，禁止随意 target+scope/instructions；`drizzle` 下一个安全 additive migration + db schema，一张提案表、unique logical key，原 `bot_handoffs` / `bot_execution_attempts` 老字段与 `attemptIntent`/original request key不改写。原 attempts 的历史 digest/legacy 版本不重新算。真实 linked 关系与 exact handoff digest/target attempt/input digest 同事务保留，读和派发重验，不新建调度器。
- `attempt-service.ts`：已有 `hostCurrentAttempt`, `checkSource`, `resolveInputs`, `prepare` 重用；新增狭窄 `propose`, `outgoingTargets`, `readyForLead`, `reserveFromProposal` 或小 service，选择由宿主派生；链接与 `BotContentStore.register` 原 prepare 事务同进退，保留原 requestKey；原 source 总是实际 dispatcher L。`beginDispatch/assertNativeIntent` 补 linked proposal 精确当前 recheck。不要用一般 `checkSource` 允许直接 native child；保持 root authority，必要时内部 root-only 防御加强。
- `native-document-work.ts`：仅为真活动 child 增 data-only `propose-handoff`、目标自己必要时 `ack-proposed-handoff`；只允许真实 root L 采用/确认；`target/active/dispatchContract/currentPlan/permittedProfile` 的安全限制不放宽。`context-runtime.ts`：按现有 scope 展示自己可提议的真实边/ L 真实可采用描述符、已有读/作用门必须保留；不把 note 升系统指令或共享其他角色数据。
- `host-tools.ts`：独立 data-only schema 与 actual dispatcher adopt/confirm 的小入口，仍 `withEffect`；原 `wy_work_dispatch` 和 `DelegationService.delegateManaged` 路径不改。新增明确宿主工具名/数据契约会影响当前精确 `managedHostToolNames` 与实际 hostContract，**需要对新包相应原生资格重新真实核验**，不沿用旧资格或假设工具可见即有权限。`delegation-service.ts` 不引入 host alternate dispatcher；若加 defense root-only 检查，保持 managed reattempt 同父原 child。
- `work-runtime.ts`：只在原结果 reconciliation 后计算/暴露可履行提案及失败原因，不新增发放或恢复回调。`quality-service.ts`/`admission-service.ts` 原 gate 共用，不新增跨工作全局串行或人工放行。`result-service.ts` 保留原 dispatcher scope，不给 A B/C 原始结果读取权；可读确认 metadata/receipt 必须在原 authorized Work scope。
- `execution-controller.ts`/既有 `work-group.tsx` attempt detail：只读提案收据、真实 dispatcher 与受件者/确认责任及其实际回执，区别 “待提案/已准备/原已受理/真实已读/确认”等；现有 MD `renderHandoff` 和原 `Task/Run/Turn/timeline` 继续用，无新公共流程页面或角色自治入口。E 用同一已验隔离包点击真实四板块/原尝试历史核实际 ID；U/I 受控不能冒原 F1 真实专业模型或实际 E。

## 6. 最小测试矩阵（不执行任何实际未授权工具；本次仅设计）

| 层 | 可以复用的原夹具 | 原真实因果断言／安全对照 |
|---|---|---|
| U / controlled I | `plan-service.test.ts:454` `executionFixture({documentFlow:true,independentDocumentFlow:true})`；`:681` 和 `:2088–2117` 原 exact A V1→B FAIL/复审 V2→C current 字节 | A 当前实际合法 artifact 提出 B/C 两数据提案收据，0 Attempt/child/slot/budget 新增，两个唯一原键；重复原意图仍原收据，合法 config/目标/版本变更时旧提案历史留存且不可当当前。仅核正常输入或合同不一致的拒绝，不构造利用、不调用被拒工具。 |
| U | 现行 `quality.dependencyReady` 同一 A/B/C fixture | A 未实际安全终态时 proposal pending；A 真作者完成后只 B 当前资格；B 真独立 review PASS 仍未收尾则 C 不可领；B 实际完成＋当前 PASS 才 C。另独立普通真实 FAIL/BLOCKED 或合法 V2 返工，原 V1 proposal 失效、关系/原审计保留，不重新派发。 |
| controlled real I | 归档 `DEV78/fixture.test.ts` 实际 HostTools/SQLite/M14 隔离 docs carrier、`DEV55/fixture/a029-dev49-private.test.ts` 原具体独审；使用新 fresh 根和当代源，controlled qualification 明示仅夹具 | A 在 current active read/effect 后数据提案，原 A 完成并实际受控原通知/资源排空；实际 L 仅在既有原结果 turn 读取精确 ready proposal，原 reserve/dispatch 一次；B/C 同 L 根 sibling、原 handoff MD/实际 A artifact hash 和选择段落精确；实际 B/C 原 current full-read/ack；实际独审 PASS 后 C 实际原 key 一次，无重新打开 A 或新增受管 scope；所有原 resource/budget/result terminal；实际 L 用原通知确认同原 target，而宿主消费不冒确认；原独立交付 gate 不跳过。对照 L 已有合法 reserve 的相同目标，proposal 不另造 child；双重复 reconcile 只原事件/收据。 |
| U / controlled I | `work-runtime.ts` 现行 result wake A036/A056 tests；`delegation-service.test.ts:811` 原非递归正常守卫 | 原计划／当前 input 漂移或普通用户合法暂停/取消后 readiness false，恢复仅实际原显式继续，原 UNKNOWN/旧真实请求不再发；只核既有 guard 断言、工具可用性 false 和零实际派发，不实际执行未经许可的 child 新委派/改图。严禁在测试夹具手写假终态、清 pause 或放宽权限以制造绿。 |
| E（未执行） | 新合法完成过且安全排空的同源私有真 App 行为样本；原 F1 合格真实 profile 若尚缺保持 E 欠项 | 真页面原派发/交接详情看到 A 真提案的节点/原成果版本、L 真实 dispatcher/实际 Task/Turn、B/C 原 recipient、独立 Review PASS 实际证、真实 L 合同确认 receipt；不通过模拟 store/RPC 冒真实操作，不以旧 DEV41 中央派发证替这次新直接提案。需要真实 role 自然选择/专业交流时仍待实际资格；私有本地载体只证明 Host 执行合同。 |

**结论：** 原 A026 可安全按“直接内容提案、真实根派发、真实派发者确认”的明确语义形成最小实现，但 L 与 A 的角色不能合并假称。若用户要求 A 真正派活并在结束后亲自确认，现生命周期与安全边界不支持未扩范围的闭环；本轮设计止于此，等待协调者集中确认，不擅自改变实际权限或执行。 
