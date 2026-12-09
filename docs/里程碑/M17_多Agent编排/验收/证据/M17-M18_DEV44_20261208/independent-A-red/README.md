# DEV42 独立 A005 单人直办收尾红测暨 B022 同场景可行性审计

## 先静态/零费前置（不启动真实 App 或模型）

冻结实际当前生产包仍 DEV40b（DEV41 执行账对应此实包）：manifest `55a4311f351d73d775e3d05852a847c2c0083db6f4e2950f27ebc7a391a42d6d`，324 overlay +19批准资产逐字节全核，`app.asar=08729a3b0d56591aa97b6e180ddbe61ca8e39926ec728d7002d7e4595ddd6134`，exe `bd06361deb4ef0d0c8c9daa6da4ddcd86d15c1e5b4d601c94403eb9dd9dd2a5f`；`source-freeze-check.json`相关17条生产路径在本轮初始也与工作区当前内容逐字节相同。没有操作共享Git/生产/验收账。

复用**只读物理原**独立测试 Profile `43c34b83-9ee5-4015-8f78-ca3b585ec48b` / provider identity1，原已验证真实 Opus5.5/high、存储安全配置摘要 `2b1321b3b3e3f6f0f7f361c718d35e9bbb4a7fa517b2096235e9e9c5704e93c1`。当前源包实际主进程 host contract `f52985bfccc86934a65bc0298a2bb45133eaad3bf9e7264e4ad7fced5150590e`，原唯一真实本host资格 `4336bb16-f4e0-4e5b-ae21-bdaca060f49f` verified/未失效、proof `05c58a3533451f9133ed803e0da7d7489407ee5870f71540d5311e3e20a9fa0d`独立重算相等，原二进制2.1.334 digest `99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d`一致。`retained-business-audit.mjs/.json`直接复用上轮17组当前+旧11组 scoped SQLite/物理artifact/workspace核方法，本次安全原物理摘要仍 `a92f08360e5f11fde415ed413807eb5c007f0016e88f140cdb91bb530ff325e0`，原DEV36a和DEV41已交付业务未变化，无原活动run、group/Work admission、pending cleanup，原54905本地端口查未占，无WAL/SHM。`hostProof.requiresNewActualHostQualification`只是早期旧DEV36a主进程与DEV40b主进程哈希不同的原静态标记；**本期同准确DEV40b包已经有上述真实当前资格，不需重新qualify**，不把该资格借给任何新宿主哈希。未读取或复制实际密钥、不启动App、不访问外部网络或发送模型请求。

`single-doc-contract.ts`用真实冻结 Zod 和 `validateBotPlan` 进行纯内存结构核验：一个自造角色、一团队slot/leader、唯一实际可选owner的generic普通文本节点、无额外独审/skills/方法/原项目paths、明确冻结自验section-text，**零 diagnostics**；仅改变成员为强制独审未配置时真实结构诊断 `member-review-unassigned`，不能简化跳过。不是正式候选、未创建任何真实业务。既有普通用户群问答真证 DEV32a `DEV32a-real-group/result.json` （真实无Work、原M14完成与回执）可复用为该子层旧实证；其精确内容是自足算术文本问答，不冒充现基线新概要问答/纯总结，源码有准确UTF8返回文字和实际turn徽标增量。见`b022-existing-evidence.json`。

## A005 真实一人直办闭环缺口：源码因果与最小真I红

原 M17 R22/A005 要求无需额外强制独审的一人普通文档小修也可在**真实验证与原安全收尾不省略**后自行交付；R25不默认再次要求用户参与。逐条静态链（所有路径见 `source-freeze-check.json`）：

1. `bot-config.ts` min(1) team slot，`team-service.ts`360–415实际自建团队只有一lead也合法、无官方默认即emptyRules/noReview；native doc `taskContract` (84–90)只准私有文档或已证项目只读，无项目写/执行/generic raw tools，本例纯文档 `private-work-documents`, `willyou-host-private-documents-v1`, `paths=[]`。
2. `native-document-work.ts`301–313 明确 direct 逻辑节点用已准入原lead本次native turn，不新增 native成员；`attempt-service.ts`358–378 `beginDispatch`写入 active 且实际agent Task/Run/Turn为source原对象、`mayIssueNative:!direct`，没有 M14子委派。`host-tools.ts`187–193看到direct回执立即返回，不走子委派。
3. `quality-service.ts`343–348 `baseNode`要求 `terminalVerified`真才有PASS，`attempt-service.ts`575–580要求原M14同已completed且真实authority，`M14AttemptLifecycleAuthority.terminal`还严核原admission released真正回执/实际资源drain。当前活跃lead工具动作 `work-runtime.ts`102–106 `requestDelivery`要求 `deliveryFacts` ready，故在同原执行turn内真实提交artifact/自验后应仍拒绝交付；不能放宽此检查来掩缺口。
4. `work-runtime.ts`32–41订阅terminal/drain、225–255 reconcile实际结算原attempt/刷新node/捕捉经验/尝试finalizeDelivery；只对 `row.agent_task_id && row.agent_attempt_id && row.delegation_id` 聚合已有子回执，direct为空；`memory-runtime-authority.ts`57–64仅捕捉原verified-memory，不发新回合。`work-runtime.ts`134–169文件全部 `enqueueLead`调用只有初次accepted及真实用户continue/review-recovery。普通 `DelegationService`的 `result-${attemptId}`通知前提为实际子委派（本例0）。原真正直属完成后**没有合法自动的同原负责人收口通知**；`verifyDelivery`又要求实际原申请/终态及drain（118–132），不能自动凭gate PASS就假称交付。手工额外continue/新Work/另一个人员均不是严格一人原自然链证明；不建议绕路。

### 独立可执行回归红（协调者明确授权，未启动实际 App/模型）

`frozen-source` 私有精确副本，复制后343源码/资产全匹配。仅私有 `src/main/core/bots/plan-service.test.ts` 增加 fixture可选 `singleLead`（原默认及原85个case不改）、唯一新增契约测试；生产路径和公共账保持字节原样。原测试文件SHA `1cb6b929426d883679f6e27e4c12f45e9fd8747aa953a2cac19ef45d2f2fecbd`、新私有文件 `c607fa2379b75325baee93856abc4a6248bd0407aa37786f1c869f2e9a53e744`、可移植 `private-fixture-diff.patch` SHA `c7435d5f94f5d41e5ea2ff9415e7fed834a2cd68e671a664ce1b2bd964d02867`、核心追加源 `direct-closure-red-test.ts` SHA `724b3e0078af09e549fbd89936edc806bedea52ba5f1b1f62442d47987458cf6`。

实测1 selected **红**、85 unaffected skipped，第一次实际运行已达到目标红，无重试/夹具修复。真实 `BotWorkService`/`BotTeamService`/`BotLaunchService`/`BotPlanService`先建一个唯一实际负责人及原Work/plan/accept，因为是纯本地U/I，原fixture明确 controlled actual native actor+activation/grant，不冒真实原生/供应商。`BotPrivateLeadWorkspace`真实物理私有lead目录，原项目目录未写；原实际SQLite `AgentStore`先原准备终态再同一已纳管lead Task及binding实际formal turn；受控 native PID 字段不具OS实际进程含义、没有native CLI启动。实际 M14 store / real `BotAdmissionService` / `M14ManagedTurnBudget` / real `M14AttemptLifecycleAuthority`（明确合成private ACL和物理drain接缝，仅本地真实存储不声称OS ACL/native）来验证终态。真实 `BotAttemptService.beginDispatch`为direct返回 active、mayIssueNative=false、重复原dispatch不再发，实际 artifact repository 封存物理文档并重新SHA；真实 `DocumentEvidenceAuthority.verify`和`BotEvidenceService.register`以当前原physical section严格equals生成host自检证据。实际原单人/文档/零额外独审。使用真实 `BotHostWorkRuntime` 和其原M14 terminal/admission订阅、真实 `BotWorkControl`、`BotMemoryRuntimeAuthority`与原`AgentTaskService`（无driver map且明确下一实际native claim不允许发行，仍可真实接受宿主新通知）；未手调settleTerminal/refresh来造成假终态。真实DelegationService无child、Git command接缝明确拒且调用计数0；project root未写、无外部provider。所有本地store/runtime闭关清完。 

**逐真实断言：**

- Work `12746329-788b-4030-885c-2bc50653a266` / Run `db7e090e-93e8-4738-908c-ea11d6a2eb31`；唯一lead Task `9b50ecdd-177e-43ff-9eb7-1b9497bda39f`。唯一direct Attempt `9c4a243d-e203-4d7b-a299-5ca0daa9555d`，原source与target Run `ae018e98-4da4-414d-9373-6e05b577d249` 和 Turn `801ef41a-26a9-4c79-898c-f8bdf1ec080c` 完全相同，delegation=null；全程1 Task、1 WorkRun、1 Attempt、0 子委派、0 review receipt。
- 实际封存原artifact V1 `5a66f32e-f1db-4aa1-b069-f979a0790ec6` SHA `a14352642a50e04601f8ecd651a71c03872d5309c4f9ab5d6f6089b39ce5c752` 实际字节重核相等，真实精确自验PASS和实际登记原evidence `924927ab-2ee2-4ed6-9a8f-3ce244bb62f3`。
- **active turn 阶段**，实际gate WAITING，deliveryReadiness.ready=false，真实 `runtime.requestDelivery` 抛「当前必要成果或复核/验收未完，不得交付」；实际交付申请0。此预期保持有效。
- **原终态后**，实际`store.endTurn`与`finishRun`，原terminal `m14-turn-terminal:801ef41a-26a9-4c79-898c-f8bdf1ec080c:19` digest `597d4f8c7b7a239dd83a4a4706f2b4394fc4c3e64e7b20aa6a80b07631d14c22`。真实生产runtime自动事件20 budget-actual-receipt（settled）→21member-admission-released（已核所有drain flags含同原receipt/digest）→22native-terminal-verified（actual attempt completed）→23node-gate-observed PASS。当前 `deliveryReadiness.ready=true` 且当前原确切artifact、自验证据齐备，原turn/source实际终态安全可核。
- **关键失败**：同一实际Task只有原两个已 completed 系统turn（准备+正式），0新非用户收尾turn，0 delivery-requested/verified，Work仍running。第2129行严格预期期望**唯一原终态关联的同原负责人后续系统/通知回合**，actual `[]`，Vitest `expected [] to have a length of 1 but got +0`；无其它失败。这一原失败是具体产品缺陷，不是模型响应质量或工具模拟。原`direct-closure-actual.json` SHA `93039efe1b9145e1116cab24865bfcfb5c8e0f49656a72f6affc0eb54a0cb3e6`、Vitest JSON SHA `7cea8a91f41dd80cb577fb3adcc483bd0d322cccb2849325a08568dfd0d6503a`、原日志和退出1皆保留。修正若产生新合法同原Task收尾通知，原测试继续验证其sourceKind=system/notification、实际queued未发行、原Task不变且绑定原attempt/turn/terminal回执，不弱化真实Gate/原收尾。后续实际需另核已终结、未知/失败、暂停/取消/漂移及重复同原terminal事件不重复通知；通知要来源可核且不扩大权限或原Work/原键。

复现命令（现已实际执行一次；当前红不盲重跑）：在私有冻结副本执行 `run-red.sh`。使用项目 `scripts/run-tests.mjs`（Electron仅Node mode运行Vitest，不启动GUI），专属HOME/TMP/cache、env-i无凭据，无互联网。所有fixture root由原afterEach清空，实际`test-tmp`已空，执行进程已结束并关闭runtime/delegation。仅已有共享只读node_modules symlink，不写共享生产。

## B022 已有原实证可否整例闭合

原要求在**同一实际Work** 确认前 V1→V2，旧V1不能授权、当前V2明确确认且重复原操作、正式原prepare无Run→唯一实际accept/当前版本和重复保护。实际9个历史B022片段按`b022-existing-evidence.json`只读核。DEV07实机create/confirm but blocked；DEV08 `DEV08-app-driver.mjs:265–275` 真UI修订 W1 V1→V2并确认，W2保持单独draft V1，真正preflight因缺资格blocked、0Run/Task。DEV33a真实同一原已确认revision（未改稿）中的失败后新群澄清再实际准备/受理；DEV37与DEV41单真实V1确认→准备/受理，不证明确认前V2同链或重复。已有 `work-launch.test.ts:108–121`原current/stale/immutable/重复真实服务，204–219原单次accept/idempotency真实I；不冒正式实际UI。

当前真实 `work-group.tsx:93–109`“历史”展开原生 `<select>` label `需求修订`，历史 `historyId` 选中才隐藏修改/确认动作；当前真 `botWorks.confirmRequirement`（`work-service.ts:388–403`）严格原current revision/digest，旧拒、同稿原确认重复回同回执。当前没有可合法操作的准确 native 历史下拉前置，不能用DOM/change/RPC换口。初始V1→V2保存、当前确认、实际预检/accept等其余UI控件都是普通Electron CDP，可在有资金与实际业务前置时执行；目录 fixture设置唯一默认，工作类型留null不需select。B022独立仍部分，不能拼无关Work证据缩减同原业务的完整E。若当前仅做没有费用的修订/当前确认，后续真实业务与旧选择仍缺，不会增加整例，故不创建新Work。

## 当前结论与未来边界

**不启动合并业务真实测试（当前0新增HTTP、0真实App启动、0新Profile/Work、0新资格/旧未知重发）。** A005当前单人自然交付缺产品末端闭环，B022已有原实际碎片不闭。不能增加一个替代执行/评审者、手动发新的继续、以用户确认代自检、跨scope补权，或复用旧业务结果。若协调者修产品，先在私有本地同原判据转绿并明确通知原M14 terminal linked、幂等、UNKNOWN/安全drain及实际原状态守卫；任何改主进程输入则host_contract改变，当前已证资格不能冒新包，按用户允许范围另核后才能真正新业务。

如果未来原产品闭环和native历史前置已具备且另获明确真实执行许可，一次新单人逻辑场景只需1次group纯概要问答（旧真实普通问答部分可复用）、纯无费V1→V2及原历史/确认步骤、1次真实负责人准备、1次同原lead直接文档自验执行、1次由宿主按原终态发出的同人交付收口；只纯普通封存文本、无新增通用工具、无项目写。保守估算新增真实HTTP上限≤70（问答≤10、准备≤15、直接执行≤30、合法原终态通知交付≤15）；仅未来候选估算，不是本轮授权，任何当前原未知不重发。现在协调者决定修复前，停止一切真实业务和App，不重跑DEV41原Work。所有资源释放，只保留私有证据。
