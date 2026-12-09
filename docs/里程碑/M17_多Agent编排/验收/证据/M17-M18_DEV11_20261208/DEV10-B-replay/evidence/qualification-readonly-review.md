# 受管 Bot 接线独立只读核查（DEV10 → DEV11准备）

边界：仅查冻结 DEV10 与当前相关共享源码、M17/M18 当前需求。未读取日常库、账号、凭据和真实运行私有数据，未调用 provider/native/系统/网络，未改生产。DEV10 manifest SHA 11c76ff8d040b683a76fdc780da870f2183dfd654543b978e88aae2679500251。实对 main/index、native-qualification、group-service、context-runtime、work-runtime、M14 authority 与三 driver 当前关键源码 hash 同 DEV10；host-tools/agent-host-tools 已变更，需等 DEV11 冻结。

## 1. 实际现状
- main/index.ts:255–306 实际组合 Actor、Attempt、Quality、HostWorkRuntime、Result(M14ResultAuthority)、M14ManagedTurnBudget、M14GitArtifactAuthority、MemoryRuntimeAuthority、HostTools、ManagedWorkBoundary，Actor 当前校验实际运行 task/run/turn/binding/generation。
- main/index.ts:269 BotNativeQualification 未传 QualifiedNativeRuntime。native-qualification.ts:94–159：preparation、native/profile、context capability、authorize/dispatch/terminal、resource inspection/drain、evidence、continue 严格缺证阻塞。元数据存在不等于原生资格。
- group-service.ts:83–87：普通 question 原输入和 blocked receipt 持久，不建 Work/调用模型；当前 view() 只有实际M14 task/turn 的 finalReplyForTurn 可投影 reply，普通问答没有此Task。
- host-tools.ts（DEV10）:136：private-work-documents 明确未有实际私有目录原生接线；当前共享还在。M14 delegation公开 workspaceMode 只有 shared/worktree，无法静默等同受管私有ACL。
- DEV10 broker allowlist 实际遗漏广告的 wy_work_memory_pending、wy_work_memory_approve、wy_work_request_delivery：agent-host-tools.ts:5 与 host-tools.ts:37–49,93–97,162；private-broker.ts:16 严格枚举，而 shared/application-bridge.ts:4 普通业务另一名称类型。当前未冻结共享已补三项及新增 reuse_input，仍须冻结后实际目录/合法call同契约测试，不能放宽任意operation。

## 2. 能复用的宿主事实与独立限制
| 接点 | 可真实复用 | 不能替代 |
|---|---|---|
| agent/agent-store.ts inputForTurn/turn events/readItemBody/finalReplyForTurn 与 bots/m14-budget-authority.ts | 原task/turn/run/nativeTurn/实际事件时间与错误码；originalM14TurnTerminal 精确原终态；originalM14NeverIssued 对原 accepted 确未跨 durable 发行边界的积极证据；只核实际宿主管理次数。 | 回合终态≠业务成功或物理排空；计费/金额硬限缺实际证明为未知，绝不记0。 |
| agent-run-service.ts:798,830,947、delegation-service.ts:695ff、directory-queue.ts | M14真实 run active/closing/nativeBusy、dispatch/settling、businessBusy、未完后代/原队列、精确目录释放事件与 DrainProof。 | drainNativeGroup 可对精确原生命周期收口有作用，不是只读函数；本次未调用。不能对未知/日常owner或只读观察自动调用。缺可信正证保留占用，不凭无PID/时间/UI猜安全。 |
| delegation-service.ts:289–334 reattemptManaged、bots/attempt-service.ts | 真实原 Task/delegation/attempt/顺序、原输入与 durable 回执；当前 profile/model/effort/access 合同、原终态及所有收口核验。原/新 receipt mapping 可独立用host核。 | 新尝试是否获准仍须当前负责人、冻结身份/权限/方法、真实可证原效果和质量判据；unknown/权限/预算不自动续，不重发原key。 |
| m14-result-authority.ts、result-service.ts | 原result key+真实parent通知+实际原回合清单、逐项完整原件digest；区分未知/部分/完整。 | 当前 verifyConsumer 默认 false（main/index未传callback），全项目无生产 results.consume 调用；received并非consumed。单MD/文字匹配不证明实际消费。 |
| m14-git-artifact-authority.ts、content-store.ts、artifact-repository.ts | 真登记工作副本/HEAD/base/干净状态产生实际版本事实；精确owner/字节摘要、不可变历史及输入版本。 | Git证明≠写授权/作者自测/真实业务或独立QA PASS；不改Git或跨项目读取。 |
| evidence-service.ts | 真实 operationRef→同attempt/actor/受权原工具保留件、完整输出、当前版本/digest的现有入口。 | 目前无可用 EvidenceAuthority，默认阻塞。真实exit0/工具output仅为原始事实；没有冻结判据/真实客观核验器的映射，不能自动断言AC通过。 |
| managed-context.ts、context-runtime.ts、host-tools.ts；PrivateApplicationBroker、task-capability-launcher、CapabilityRunRegistry | 冻结静态角色/当前MD入口、逐材料原字节和每受管宿主动作前withEffect、scope/identity；真实私有桥已有原会话/lease/撤权；官方方法完整包registry/read可复用。 | 受管宿主操作gate不等所有原生文件/工具硬ACL。普通applicationTools支路已有原项目/应用授权，受管场景仍需同时取Bot冻结任务的真实交集（list/call均核，CLI/插件等同）；不可把可见目录/Skill/模型文本当权限。 |
| 三driver | Codex实际developer静态指令且原nativeId核；Claude SDK preset-system append；AG实际声明 session append；原launch/turn核身份。Codex readOnly及Claude受控权限是实际复验起点，AG明确readOnly unsupported。 | transport/open成功≠精确ACL、自动压缩、角色/当前材料再读、原生恢复或必要完整方法实际消费。没有相符真实资格，不以品牌/版本/替身/历史D42自动颁发。 |

## 3. 最小实施顺序（保持 fail-closed）
1. 先分出 M14OriginalReceiptAuthority（仅历史事实，不颁发新入场 grant）。在真实 M14 收口生命周期持久保存原(task/run/binding/generation/turn)的 drain fact：核 originalM14TurnTerminal / NeverIssued、经核原进程owner正证、派发/turn/业务租约/后代/pending native requests/真实队列释放。NativeResourcePolicy.drain是同步接口，只消费已持久的实际异步收口事实，inspect不做进程操作。无队列的私有/只读也要真实收口正证，缺项继续 unknown；Attempt.verifyTerminal 可在确切原终态及对应真实 drain 后证明，不必把历史事实审批推给模型。
2. 原/新 reattempt receipt关联由宿主核实际 M14 row/request/sequence/原Task/input，不从模型判断映射；只有冻结原权限、明确原效果及真正安全终态和质量策略满足才准新的有界attempt，新动作继续经真实准入，unknown永不换key、不能从错误码/时间猜未执行。
3. 结果消费需要同业务事务明确建立 result receipt ID/fullOutput digest → 实际artifact/quality/terminal/decision目标及其当前输入摘要的已采用关系；目前Artifact输入仅 requirement/attachment/artifact，不能从内容相似推消费。只让 verifyConsumer 验实际存在且可核语义的关联、同key幂等；无证明仍received/unknown。先做好观察/显示。
4. EvidenceAuthority先限定实际同scope/attempt的原工具及完整保留原件、现冻结目标和明确受权核验器/AC的客观结构事实；通用命令exit、助手文字、caller hash或仅传送不得当任意PASS/FAIL，作者自测、独立review、QA分别真实收入。未实现确切核验器时保留原始回执/未知。
5. private-work-documents 保留ContentStore/Repo统一Work逻辑根。角色/长期记忆/他成员草稿及已发布历史不可写；只暴露获准当前材料和本成员草稿，不能暴露全部ContentStore或共用项目cwd。现FileService/lease适合精确用户查看，不等成员native ACL。若走M14 native，需真实独立受管私有cwd/登记owner+原delegation ledger、内部受管类型；不映射shared/worktree。无已证native ACL、immutableInputs、真实当前合同和必要方法、真实权限前置仍blocked。
6. 资格供应者按实际driver executable/版本、原Profile/model/effort、有效通道和配置/权限、真实静态/当前读取/必要完整方法、实际同轮自行自动压缩及恢复证据共同核证。native动作硬ACL、当前资料正证（未证即拒）与所有业务工具权限取交集，不通过单改档位或提示词。真正已证组合小闭环；其它保持blocked。真实路径/未授权动作、三driver压缩和恢复必须后续合规隔离实测，不把现readOnly、SDK回执、D42旧事实或替身当准入证书。

## 4. 普通群问答：已有纯文字传输，但需明确非执行语义
- 可复用 provider-client.ts:408ff generateProviderDraftText：实际provider-backed三协议纯文本，无tools/CLI/项目文件/自动retry，有界输入输出/timeout，接受完整单结果与实际model精确匹配，避免凭据文本；BotDraftService.produce 已对明确可用provider Profile/model、before/after identity校验，不自动使用login session。
- 不能把草稿函数直接当真实角色会话：Gemini草稿强制JSON，当前adapter没承诺精确reasoning effort或真实native保续；已有Claude textOnly是提示词优化专用途且explicit reject managedContext。M18 BOT-06普通答疑不新执行Run；BOT-31/M17 R35对真实角色（含沟通/准备）静态/再读/压缩有严格要求。若产品允许独立的非执行纯文字答疑，应记录明确非原生通道，不冒充三driver正式E。如果合同必须真实负责人native，继续blocked而不是静默换模式。
- 独立纯文本仅处理明确 group kind=question 且授权原负责人答疑；原receipt的冻结有效 recipient/version+准确已许可provider Profile/model/档位支持（缺或未证即阻塞/显式选择），只给获准普通文本/必要少量群历史，禁止自动送项目文件、其它Work、私人记忆或附件。不发送tool环境；用户想执行时要求显式新目标/确认，不能自动转Work。
- 请求前持久原question及原实际recipient/version、允许文本intent digest和唯一answer operation identity，provider前后检原scope/版本；pending/issued/received/blocked/unknown真实区分，重开/异常只核原key，未知不盲重发。当前群reply只由实际M14 Task/Turn投影，需独立持久text答复receipt类型，UI按既有receipt/list投影明确“纯文字provider答义”、真实offering/可核档位、原收据/限项，不虚构Task/Turn/Run/模型原生证据。BotDraftService内存operation Map不足持久群历史安全合同。
- 未获得实际provider支出/账号/模型使用授权、实际配置协议或身份无法核对时仍blocked；本次只读可行性，无任何外部调用。

## 小结
先补无需给新grant的可证宿主历史收据/真实消费/evidence和严格broker接线，维持现fail-closed。独立纯文本存在可复用transport但产品必须区分受管native与非执行答疑；真实私有路径ACL、动作硬Gate、原生同轮自动压缩、必要材料/方法实际读与恢复须后续有权实际证明，未证不可开执行。
