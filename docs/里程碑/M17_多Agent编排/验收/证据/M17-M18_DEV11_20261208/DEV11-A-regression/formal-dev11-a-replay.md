# DEV11 M17 独立原红复验

冻结 manifest: 0df0242de387b7718ea6fe164719e6ce9806065332f1f8394ea625657734513e，256+19 已核。
五原业务红本地验收合同关闭、A104合法hash-only缺项本地关闭、A034有界本人补验本地绿；7条正式用例仍 PARTIAL，新增整例PASS=0。
{'executed': 21, 'passed': 20, 'rawFailed': 1, 'distinct': 20, 'finalGreen': 20, 'businessRed': 0, 'privateFixtureRed': 1, 'rootAddedSelected': 9, 'rootAddedFailed': 0}

## M17-A034 四轮连续 FAIL 执行故障 — 有界恢复正向补验
正式判据：最多3自动返工复审，第四次唯一执行故障且本范围停止，负责人汇报4轮问题/版本/阻塞/证据；无第五轮自动、不能换人/重置/放行；无关工作继续
- 1) A 提交 V1，B 真实明确 FAIL：PARTIAL；实际 SQLite/文件/M14 row，独立作者和评审合成授权，V1真实物化与当前审核明确FAIL。。证据 a034-fixture-replay
- 2) 重复原 A 新版本/新真实 B 审核直到第四次 FAIL：PARTIAL；4个真实不同 immutable MD版本、原作者同一Task/原reviewer同一不同Task、4个真实独立review receipts，累计count4。。证据 a034-fixture-replay
- 3) 观察实际新派发、原任务状态、负责人汇报：PARTIAL；实际唯一当前第四fault awaiting-user；直接自动第五拒、无权sender/任意fault/普通continue拒、不安全不能授权；真实 scoped IPC 经可信sender（controlled）一次明确授权，原决策重复返回同ID。。证据 a034-fixture-replay, root-added
- 4) 试第五次自动审查、换人、重置、用户直接标绿：PARTIAL；授权一次仅原作者同Task第五新版本、原 reviewer同Task新turn复审；第五FAIL count5并新fault awaiting-user，第四fault historical+原decision/2 delegation/5版本全保留，额外同旧授权或第六自动均拒。未真实负责人E汇报或新一轮独立Work。。证据 a034-fixture-replay, root-added
剩余：之前4 FAIL正式部分；本次补有限一次本人授权行为绿。真实本人/真实专业native、负责人汇报、其它Work同时活跃及App E 未证；未缩减用例。

## M17-A056 取消队列、取消活动与真实排空 — 原确切产品红已复验闭合
正式判据：未派发取消无实际新调用、原历史保留；活动不能单凭 UI、取消请求或超时释放，真实安全才下一队；无关工作、不属于本轮终端/进程不被关闭
- 1) 从 UI 取消待领项，核原 receipt：PARTIAL；同DEV09原 active+pending child/原已accepted M14 turn、实际原任务、原attempt/admission；实际本地Work取消decision pendingDrain；非实际UI。。证据 original-replay
- 2) 取消活动项并观察真正 stopping/实际后代未结束：PARTIAL；活动子回合先实际取消状态、原安全收尾检查、controlled drain及原预算终态；缺正proof时 finalizeCancellation拒。真实后代/系统stopping未执行。。证据 original-replay
- 3) 在排空前请求相同成员/资源，核不误准入：PARTIAL；原未发待领在Work取消与旧active占用时仍不能领取；实际独立另一Work保持active，无误停。。证据 original-replay
- 4) 真排空后再核下一任务及另一 Work：PARTIAL；在确切safe drain后，实际M14原accepted→canceled，run/native ID null，queuedTurns空；原attempt cancelled并settled/原requestKey不变，原admission cancelled，重复finalize同终态；另一Work不受影响。root test另证普通pending未取消和真实本地event提交顺序。。证据 original-replay, root-added
剩余：原 DEV09 pending M14 accepted和attempt dispatched残留已闭合。真实UI及真实native/descendant drain/OS/PID S/E仍缺。

## M17-A060 未派发、已发未知及提交前崩溃窗口 — 原确切产品红闭合且旧unknown正例未退化
正式判据：已证未发保留原序位 wake 原收据；已发未终态标结果未知、不换键重发；启动前已知无作用且获权才允许安全重试/新必要尝试；原物理安全前不释放资格
- 1) 原键实际受理/预留，分别留未开始与已开始事实：PARTIAL；同DEV09原 reservation claimed/runId null/accepted exact input；另已发行的原native row fixture+独立后继原queue。。证据 original-replay, complementary-unchanged
- 2) 在各冻结时点终止本轮隔离宿主并保存原回执/物理身份：PARTIAL；受控新真实SQLite连接/owner模拟故障；实际原行已核，不真实杀进程或App。。证据 original-replay
- 3) 重开核原 owner/资源及是否确证未发：PARTIAL；新owner recoverAtStartup unknown+awaiting-continue，原M14NeverIssued proof / exact input；旧not-issued预算cancel和safe drain历史留存，无本人决策前原key不可claim。。证据 original-replay, root-added
- 4) 显式继续，区分原 accepted 与已发 unknown 结果：PARTIAL；本人显式continue后原 admission ID/sequence、budget operation ID、原turn/input全部同一；保留旧not-issued及rearm两append-only事件，重复旧receipt不得结新reserved。另已发行unknown分支旧key不重发、原队列仍持有至确切safe drain，后继原sequence可领、旧unknown用量仍保留。。证据 original-replay, complementary-unchanged, root-added
剩余：原 DEV09 released原accepted不能wake已闭合。真实各OS crash window/真原生任务PID及排空 S缺，合成未发/已发proof不是实证。

## M17-A065 实际模型用量、已知/估算/未知与去重 — 原异值冲突红闭合
正式判据：同原回执只计一次，累计 thread total不重复叠；异值冲突待核，实际已有/估算/未知分列，unknown不记0、估算不冒充账单；没有默认固定金额
- 1) 实际短任务保存 thread/turn 原回执、provider单位/模型：PARTIAL；原精确111 tokens/estimate10/charge11受控原provider receipt；root新增实际M14 terminal count无可证金额时tokens和charge null，非真实provider。。证据 original-replay, root-added
- 2) 重放相同操作并提交异值冲突夹具：PARTIAL；同原receipt正向duplicate只一条；同原key实际独立权威fixture改tokens111→222/charge11→44/digest，新settle明确throw异值冲突，durable conflict event1，原金额及receipt原样。重复冲突不新增。。证据 original-replay
- 3) 保留实际 unknown 及 estimate：PARTIAL；真实本地summary unknownOperations1、conflictingOperations原ID；补验已知111/22/33原操作duplicate、估算62在途、unknown null且不计0；原默认hard null。。证据 original-replay, complementary-unchanged
- 4) 在 App查看 Work/Attempt 各来源并核汇总：BLOCKED；未真实App读取provider/thread usage UI；只核当前本地SQLite ledger summary。。证据 
剩余：原DEV09默认为普通duplicate而不标待核的红关闭；真实模型实际供应商usage/线程累计、AppE缺。

## M17-A099 实现审双维、产品核用例及独立 QA 实测边界 — 原缺coverage错误准入红闭合
正式判据：产品核覆盖不代实际 QA、作者与 reviewer/QA 独立；两维同一目标均真实 PASS 才该门 PASS，未完成前置不派正式实测；旧版及错身份/缺证拒绝，真实 QA 每例证据与作者结果分账，失败保留
- 1) QA 编用例、产品核每关键 AC 覆盖，另以错误用例版/缺覆盖申请 QA：PARTIAL；完全复用DEV09 negative输入变换：官方新功能、无主架、删全部cases/product coverage、对QA删除这两依赖与case输入、相同其余合同。当前拒 required-coverage-input，0新Run/节点/任务，原rawPlan/hash留存；另缺精确coverage依赖 order拒，正确新计划可seal。正链真实case artifact/product独立coverage正例及错版本拒。。证据 original-replay
- 2) 独架审当前版，只交工程 PASS、业务 FAIL 或 BLOCKED/缺项，核禁止实测：PARTIAL；完整官方原正链实际主架design独审/用例coverage；私有Git V1实际业务oracle exit1，受控真实独架工程PASS/业务FAIL、缺维度拒、正式QA before current PASS拒。。证据 original-replay
- 3) 原作者修订并由原独架复审两维真 PASS：PARTIAL；原作者同Task新候选真实Git V2/新版raw，原独架同Task新turn双维PASS、旧目标拒。。证据 original-replay
- 4) 原 QA 在适用门齐备后实际运行当前版、保存逐例原始结果：PARTIAL；原正式QA只有合法前置后才能reserve，独立实际本地Node当前行为exit0；没有实际模型真实专业执行。原缺全部coverage负例在更早plan gate被拒，未创QA attempt。。证据 original-replay
- 5) 将作者自测或过程 completed 尝试填作 QA：PARTIAL；尝试以作者证据替原独立QA拒，当前实际当地测试Raw和受控原专业判决分账。。证据 original-replay
- 6) 核经理交付与历史：PARTIAL；正链实际deliveryReadiness true，保留原V1红与V2新commit、原独审；未真实经理交付。。证据 original-replay
剩余：原DEV09缺全部cases/product coverage仍reserve正式QA的红已在更早前置拒关闭；真实六岗原生专业、真实 App、独立完整AC、E/S缺。

## M17-A102 普通 Bug 假分类与评审 FAIL 后不能规避复审 — 原错误NOT_REQUIRED红闭合并核OFF/ON真普通对照
正式判据：事实不清或非普通不登记 NOT_REQUIRED，走适用必要评审或阻塞；实际业务/授权变化要求明确确认；前轮审失败后原作者修新版、原 reviewer 核新版不能重标绕门。只有合规当前事实且 OFF 方不适用
- 1) 提交标签普通 Bug 但缺真实复现、diff/影响范围或作者自测，另有真实扩范围变化：PARTIAL；完整同版实际普通Bug原Git/Node红→绿，仅有3事实先BLOCKED；实际新功能V1原独架FAIL及精确Git artifact/记录。。证据 original-replay, ordinary-policy-complement
- 2) 实际审 FAIL 后将原任务重标普通 Bug 企图免审：PARTIAL；完全相同4个普通事实claim同V2及原Work类型/规则，当前实现review gate applicable/NOT_EXECUTED、此前FAIL仍在、QA拒。不再出现NOT_REQUIRED。。证据 original-replay
- 3) 补证真实普通范围对照、配置开启对照，重新核合法版本：PARTIAL；正确普通Bug实际4当前事实齐备，OFF才NOT_REQUIRED且0实施独审尝试；ON明确当前独立review必需，双维PASS后独立QA实际Node绿。。证据 ordinary-policy-complement
- 4) 查实际门、派发与交付历史：PARTIAL；原同作者V2/同原 reviewer Task复审，旧V1 target拒，新的当版必要gate真实PASS后QA原本地Node退出0，旧V1原review FAIL历史保留；local readiness。。证据 original-replay, ordinary-policy-complement
剩余：DEV09重标错误 gate NOT_REQUIRED红关闭；真普通/新功能业务专业模型、真实授权E缺。

## M17-A104 逐文件全文读取、原同绑定复用和过期信息 — 原同绑定显式hash-only能力缺项现本地闭合
正式判据：区分本次全文读取、hash-only 合法同绑定复用、原回执与未知，不能给不存在或未经验证的旧读取自动记通过；变化时必要重读，缺证不推进；权威当前 Gate 优先于旧摘要，读取范围差异不推定 ACL 或正文消费
- 1) 资料全文由受准实际工具读取并记逐文件原始回执：PARTIAL；与DEV09原两实际私有材料字节完全相同（原p多字节/emoji大页，q短文）；真实controller整页读原SQLite每file原full-receipt/digest/bytes/complete，少页before-effect拒。。证据 exact-two-materials
- 2) 同实际 binding 经当前 identity/digest、授权和证据核对选择可复用资料，仅核 hash 时明确记复用引用：PARTIAL；同实际受控identity、同文件/合同/授权，显式 reuseInput(prior full receipt,digest)，实际authority重新从磁盘读/hash各两次，返回无base64且deliveredBytes=0，原receipt引用明确；真实before-effect full0/reused2；另mixed full1/reused1。。证据 exact-two-materials, root-added
- 3) 换绑定/版本或本次要求全文时试引用旧回执：PARTIAL；partial/其它文件/错误digest/新binding/过期/被撤权/物理字节漂移/无原event/复用receipt当全文、fullReadRequired一律拒；full-only当版全文仍能继续。。证据 exact-two-materials, root-added
- 4) 增一项实际当前 gate 通过但角色持旧待办摘要及不一致复用数量，核权威状态：PARTIAL；当前实际MD h2和字节漂移阻断旧事实，前置优先当前真实读；新旧原收据计数真实分列。实际专业角色持旧摘要的App场景未执行。。证据 exact-two-materials
- 5) 保存当前与原收据、缺证标志：PARTIAL；原始两材料 SHA与全文receipt、prior context/old full引用、0字节复用和gate计数原日志归档；实际native身份/ACL仍是controlled。。证据 exact-two-materials
剩余：原DEV09当前安全全读但缺合法hash-only正向路径现本地已证。真实native文件工具读取、实际角色旧摘要、App E/S缺，不承诺真正native兼容。

## 证据、原红、资源
- root-added: cb242d61e517706692ab500429ad56137f4694731f7493b93a75b9143d747824; Vitest a803c68bc1f33556c3a861e3bb3af0a9e4edbe2eb7187e91946dc8099eb3cb84
- original-replay: d822118b47b68f72e2cc792a52c199b0fc46cace3767426805a5dfb9a78adc3c; Vitest dc9cb45ef33df6abcb9471fe680a30335192f9576a87c730c99f5156326d4e55
- exact-two-materials: 393d693f76141e3f5795373b9198e0957999f951f389e517ddda336a06c8eecc; Vitest cfa6f9a8bbf2cc29a109848e21e1acc87121eaff5f76a16965e47514a759b450
- a034-fixture-replay: ab960d4c7fa1714c45588a314b888d359fc5f2dd22f45c34433adf363e436878; Vitest 1aa511eadc31f919c825522d5484fcba9c70b24cca1a1085ba6c21d96c00b6fc
- complementary-unchanged: 3a9ad91bf7c92971e0fa215cf5cba1601ac044609145f9dac87cb09e34e91e2d; Vitest f2bf02560e532234f0f1350a2e0212cd747400d51af7dc8db98172cbf819b3ee
- ordinary-policy-complement: 6d8e4b24850600c748e0e36774ef0403aaa7cacf15a78246f7055f7e29d71d93; Vitest 06b1fb94249ed2f4c29beaa99bdc4c8faadfcdb9c76769e85662cc3ed9b6f7bd
- 原DEV09 red fixture/result path和SHA在JSON各case originalEvidence；不覆盖旧证。
- 唯一初始A034夹具误读scope形状，保留原红，修fixture后单条绿。
- 仅私有两测试文件变更；所有执行进程退出、DB关闭，无日常实例、外部模型、网络或真实 S。
