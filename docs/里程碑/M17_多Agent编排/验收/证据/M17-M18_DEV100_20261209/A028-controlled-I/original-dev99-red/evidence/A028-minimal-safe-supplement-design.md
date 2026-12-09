# M17-A028：正常终态缺结构化回执的最小补证合同

**只读设计/私有验收建议，DEV99；未改生产、原型、正式账或当前 A005 包。**

## 实际红及边界

原 A028 第4步要求原任务经 Host 明确提示核原实际成果并正确提交。R05 把实际回合终态、原始结果与专业 Gate 分账；R08 不把缺证/真实阻塞改成明确业务 FAIL 或自动重试；R13 不将尾文/退出码替代真实证据；R29 保持原任务/版本/角色/权限及原键。

新夹具使用真实生产 Work/HostTools/M14/SQLite，但只在独立私有内存 qualification 上使用惰性合成文档载体。没有真实 native、Git 写入、模型、OS ACL、应用调用或凭据。其唯一业务合同断言失败在测试第568行，而不是启动/观察器失败：

- 原 Attempt cbac2aa3-4d9a-4be6-94f2-e160047496ab 已真实宿主核终态 completed、准入 released；原 M14 Task 8c988821-4149-49c3-99a2-e4e3115fceec、delegation、attempt、turn、resultRevision=1 及已消费完整原结果均保留。原尾文不自动生成成果，0 artifact/0 review、Gate BLOCKED、不得交付。
- 原既有可信本地 Continue 控制已真实接受 1a7b28cd-b06f-4b04-889f-268b4875bfca，同原负责人实际收到 bot-continue:<decisionId> 原系统回合；不等于特定补证授权。
- 当前最接近的正式 wy_work_prepare_reattempt / verified-resume 原请求拒绝「缺原尝试明确安全终态及受权续接凭据」。1原 Attempt / 2实际 Task / 1 delegation / 1 M14 child attempt / 1 child run、1 child turn、0成果和审核、1派发意图、4原发行事件，前后全相等；没有换键或尝试其它 reason。
- 控制继续和拒绝都真实走现行服务。最后只正常完成本轮 lead 并用可信 pause 保留原未完成 Work；12项安全计数0，持久 nativeProfileProbe=0。没有造 PASS 或 FAIL。实际 worker 62362 exit（测试故意红 exit1），协调者精确 ps/lsof 均空，DB inode437454586/原SHA只读前后不变。
- 原完整证据：A028-01-actual-completed-no-structured-artifact.json、A028-02-explicit-user-continue-original-supplement.json、A028-03-closed-incomplete-original.json、A028-independent-closed-red.json。不重开此红根。

## 根因（不可仅放开已有 reason）

- attempt-service.ts:560–597 把原 M14 completed 写成已结算 Attempt completed 和等待质量 Gate，正确。不要覆写这个原状态。
- quality-service.ts:343–358 原终态独立核实后若缺当前必要成果就 BLOCKED，正确，不是 FAIL。
- attempt-service.ts:358–368 原 reattempt 同时需要实际终态/授权与具体质量许可。现行 quality-service.ts:486–511：临时重试只确证 failed；verification-retry 需要已登记当前 BLOCKED 的独立审核；business-rework 需要确切 FAIL / 新获准需求版本或新复审目标；verified-resume 仅 prior failed/blocked。普通 completed+缺结构化产物不符合任一类。
- context-runtime.ts:234–238 现有 M14 已证业务返工/未发临时失败许可之外，须实际 native 单独适配；NativeDocumentWorkRuntime 没有新的补证授权。因此仅将 completed 加进 verified-resume 枚举判定不安全，也不足够。
- work-control.ts 普通 Continue 仅是 Work 级合法决策；不得从原因文本、模型自报或按钮宽泛推导出特定原 Attempt 的新许可。

## 推荐最小新语义及接线位置

### 1. 单独状态、原决定（记录，不发行）

引入窄 reason 举例 missing-output-supplement，区别于临时重试、业务返工和审核复验；界面/投影可显示「缺结构化回执 · 待明确补证」，原已完成 Attempt 不变、当前质量仍 BLOCKED。

新增受可信用户控制（沿现有 createBotControlController / BotWorkControl）的一次**针对原 Attempt 的补证决定**，或经已批准业务合同明确定义的可信宿主决定；不是 Agent 可自行授予的工具。最小第一版仅针对原合法委派子任务，不扩展到未知/direct/其他角色。决定记录本身不启动运行、不自动派发/重试，不改变权限/预算，也不能自动让原暂停 Work 继续；普通恢复仍按 R09。

决定必须由真实宿主读取并精确冻结：

- 原 Work/Run、当前 Plan/Requirement/节点合同及状态版本；原 Attempt ID/request key、原实际 Task/委派/agent attempt/turn/resultRevision，原成员及冻结配置；
- 实际原 M14 completed 终态、真实原完整结果及已安全收尾的证据；必须为当前 latest 原 Attempt，无 unknown/未解决操作/后代/请求/占用；
- 精确仍缺的原合同 output keys 和原申请意图摘要；现有成果仅保留、不得覆盖，不允许凭空补其他输出或改需求、方法、成员、Profile；
- 原授权与当前真实准入/资格仍成立、无当前待确认新需求或取消、无现行权限/预算阻塞。只提供原批准作用域内原材料和缺回执补证，不重新执行旧业务副作用。

使用可信主体和明确原因、唯一请求键、预期版本、精确意图摘要保存一次收据（沿既有决策持久化机制，独立补证类型）。同键同意图返回原收据，异意图拒绝。禁止将 general continue 当本授权，原事实不足仍 BLOCKED。

### 2. 只允许领取一个同原任务的确切补证

- shared/bot-execution.ts 新 reason；quality-service.ts 单独只读 missing-output facts 判据，直接核当前必需输出实际缺失，不解析错误字符串，也不借 FAIL 放行。
- attempt-service.ts:reserveReattempt 新 reason 必须有对应精确决定及持久原收据；最新 original completed、terminalVerified 真实核实、合同、当前角色、缺项集合仍一致。由原实际负责人在当前读取门内明确申请，context-runtime.ts 和 M14AttemptLifecycleAuthority.completed 仍验证原终态；新的决策并不替代真实 native 资格。
- host-tools.ts 仅展示/接受受权决定的本原 attempt；既有 beginDispatch、M14 真实准入及 DelegationService.reattemptManaged 继续是唯一实际入口。原旧委派、同一 child Task/冻结成员、同一获准工作域；记录新明确补证的业务 Attempt、实际 M14 Attempt/turn。可核原 binding 才原会话，否则按 A062 独立真实资格处理，不假称 same session。
- 宿主给新的**有限明确**补证输入：从原已可核资料登记原缺项；无新业务执行或任意作用域。原未知、操作结果/真实候选无法核证、权限拒绝不适用。软件场景未来只能对真实原干净已核候选补登记，不用宿主造 commit、写源码或复制报表替真实作者。
- 一个决定只关联一个新补证 Attempt；同原决定/同意图重放只取原 Attempt/dispatch 收据，异键/意图冲突、已变更版本拒。若原补证又无结果或受阻，保留原新回执，不自动循环，不算技术重试或独立审核失败；下一次必须有新的明确有界有权处置。结果未知只查询原键。

### 3. 预算、资源、质量仍是原门

授权与只准备阶段不预支虚假消耗，不扩大额度。实际新合法 M14 turn 通过 BotAdmissionService/budget/resource 原共同准入，仅在确证获得资源及实际发行时计一次新受管回合；保持原已结算用量，不能重置原预算或把 unknown 当0。资源未安全释放、身份/资格变化、限额或未知都拒，决定和原收据仍保留。

原结构化输出在新真实受权作者回合经 BotArtifactService.submit 按当前合同和精确来源登记，然后用原真 BotEvidenceService/独立质量门验收。补证收据或真实完成并不自动 PASS。原实际旧 raw evidence 的作者/attempt/turn 来源必须准确保留；不能复制成新回合实际执行。若确证同原现行 Git 候选且真实证据仍适用，可由独立权威验其原确切引用；若证据不适用，按已批准当前真实验证重新核，绝不假造测试或重复未知作用。当前确定性文档可以真实重核原封存内容，但原 A028 软件真Git、真实作者/测试、独立 review 和 E 仍另外验证。

## 可审查验收

建议形成 RED→GREEN 同一合同的**新独立私有纯文档** I（不重开现红根），先重复原红真实前置，再只做一个明确补证决定。实际断言：

1. 原已完成无结构化产物：原 Task/Attempt/turn/resultRevision/原终态与排空，当前 Gate BLOCKED、0artifact、0review失败数；仅尾文/一般 Continue/无专门决定/非可信调用不得产生新尝试。
2. 明确可信补证决定只登记，0新增 Task/Run/turn/dispatch/budget issuance；重复同意图得到同一收据，异意图/错原版本/已有产物/原资源未排/允许范围改变/unknown 不产生新动作（只用本轮自造合法数据的确定状态，不试探真实权限）。
3. 原负责人读当前并申请一次确切同源补证，原决定一次、同 old child Task、same delegation、same frozen member、原原始尝试已完成保留；新 Attempt/实际 M14 turn 只有1，原物理工作域不变，预算仅真实新回合增加一次，独立其它 Work不变。原 unknown 不发行，不能用新 key 补旧未知。
4. 原作者实际在同一合法任务提交原缺失结构化文档，宿主实际核字节、当前合同和确定性验证；原 Gate 从「缺」进入真实当前结果/必要待复核，仍不得凭缺回执补证或尾文实现质量 PASS。正式全必要独审仍按原规则。原日志/结果/历史/预算完整可读。
5. 所有本轮资源正常收尾，独立闭库逐原键/decision/Attempt/turn/result/受管回合/旧状态比对，0 unknown / 0未收尾 / 0额外业务。真正软件 Git/Native/E 层另做，不能把本地文档绿计作 A028 whole。

此新语义属于已批准原 A028 第4步及 R05/R08/R13/R29 准确恢复，不能作为新通用执行/权限入口。另一个真实 App/E 或模型资格测试必须通过当前实际权限证明，不能用本试验资格作为正式。
