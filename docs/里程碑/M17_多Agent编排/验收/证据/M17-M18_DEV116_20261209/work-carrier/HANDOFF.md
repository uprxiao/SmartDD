# DEV116 · A005 合成单文档 Work 的严格前置（仅离线准备）

## 裁决

冻结 DEV113（387 路径逐 SHA；manifest e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db），原 DEV115 helper 0eab034a561ca36aaf899874af4cfea2d228600ea1c404853a4899c6976d5869 未动。私有衍生源、描述器投影和 witness writer 全部 node TypeScript --noEmit 成功。35 项纯协议判据通过；实际 56 个冻结迁移只在内存建立空结构（170 表），41 个实际 SELECT 逐条 EXPLAIN 成功。无实际产品 DB、App/native/模型/工具、账号或外部使用。这不是 A005 的 I/E，更不是 Native 资格。真实 DEV116 资格本轮未通过，原 Work 未开始。

本轮不能将此模块作为立即可运行的外部 relay：
1. 后续 host contract 变化后必须建立新实际、当前、未失效的同 Profile 原资格。没有真实 verified proof 则不 arm Work。
2. 需要独立已获准、无外送的当前 Work envelope 前置：同一实际 SDK 的完整顶层 option 摘要、实际整块 base system shape、实际历史 system shape 和全部 25 个 native 声明的真实形状。只按已知的等价整块 shape、实际新证据；若 SDK 增减字段、schema 转换、历史没有完整 role payload、发生压缩/重序列化、计数请求、或首次 metadata session 与真实 binding 不一致而未有确证，当前 policy 保护停。不能从一次被拒外送请求自动学习或重发。
3. 还要有真实当前 Run/turn 的只读 authority（见下），实际独立 owner/物理出生/进程与根守卫以及已授权外送输入。无任一事实就失败。真实 App 在发包前是否已持久化必要 transport/turn/终结 item 的时序还未运行实证；仅允许原 ingress 有界等待实际持久状态，不由驱动重复业务请求。
4. 本策略故意预先锁定业务自由文本的字面 SHA（已知合成、决策前审查），允许真实模型选择业务动作，但其他模型自选措辞可能保护停。只能事前批准合成候选文字，不能在失败后把未知文字提升为许可。无额外的项目权限、代码/命令、实际工具申请、Skill/方法/记忆应用、外部业务、独立复核冒名或旧请求。
5. 当代真实 SDK 的完整 native tool result 必须既匹配本批真实返回历史、又有实际 agent_items.nativeReceipt 与原业务对象/事件。没有原结构或只在未来回合才沉淀时该阶段仍缺。离线测试不代替这一步。

## 文件与 API

- actual-static-descriptors.json：实际冻结 BotHostTools.list managed 分支生成的全部 25 个静态 descriptor SHA；actualRuntimeAuthority:false。仅用分支条件的独立纯投影，无实际角色/业务调用/资格，不调用 call。catalogDigest db956ac081acb63981a2c243d1e4d0727343b515b4d5aed06faf516bef6cd072。真实 App 必须另外同原 actor/host proof 和实际完整 outbound native 描述器逐一证同；helper I 可追加 observeHostCatalog 的真实 run 观察。
- expected-synthetic-role.json：实际冻结 compileManagedContext 且项目规则无的确定性合成预期。2839 bytes；payload a77bb7cc43c8a20cde92340ff0607c7e35860dda4cd7bd43d271b77d884272bd；roleBundle c7b6b6405e36cea63802ad7da5c136bc0ed8afa57152ccf256da4fc9e9bf7240；actualTransport:false。原角色/Work 由实际持久化 version 与真实 transport 另证，禁止以此冒实。
- work-policy.mjs：纯同步比较与 ledger，不含 HTTP/网络/子进程/工具调用。依赖同批 A agent 的 ../qualification-carrier/native-base-system.mjs（独立所有者只读 SHA）。createWorkPolicy({mode,productionDescriptors,expectedRole,approvedBaseSystemShape,approvedEnvelopeDigests,approvedHistorySystemShapes,approvedLiteralDigests,assertOwnerScope})；mode:'offline-test' 永远 forwardAllowed/releaseAllowed:false。Live 只由协调者独立明确授权，assertOwnerScope 必须是真实当前 owner/资源证明，不可使用恒真谓词。optionDigest(body) 只摘要除 system/messages/tools/metadata 外其余 top fields（确切实际合法前置）。
- armStage(next,actualFacts)：只能 preparation → launch-preflight → work-execution → closed-observation；固定同 root/userData/DB inode+device/host instance PID+birth、同真实 project/team/lead/revision/Work/确认需求/profile/proof。真实 preparation 的 plan 必须完成原结果与终局响应，后两阶段再固定真实 planId/digest、prepTask、prepareId、clientRequestId，独立只读复核原 accepted launch receipt/run；闭合还要求原必要 effects 的真实已校证结果历史，实际最终交付/资源正常退出另由产品实证。
- checkRequest(path,body,readonlyAuthority)：只 /v1/messages，同明确 model/effort，完整静态 role 字节+实际 transport proof、实际 base system、全部描述器 name/description/schema SHA、确切 native session/device、实际原输入和历史工具/结果，逐次同真实业务。当前 epoch/ingress/授权/连接/发前再次核对由协调者现行正常 relay 独立保证，ok 只是本模块比较结果。不得二次 check 原 body 代替真实重新核，重复 body、未知请求保护停。
- recordResponse({requestId,status,complete,stopReason,content})：只在协调者现有安全 relay 已逐项证实完整、有限、实际 provider-owned 响应并缓冲 message_stop 后、向 SDK 释放前调用；绝非任意 SSE delta/错误/假 tool receipt 成功。仅已列出的本合成 scope 工具；准备仅 context/input/reuse/submit_plan，执行同一直接负责人、原字面 artifact、验证、原证据、原通知后申请交付。允许独立 input 读取组，不允许一个响应混多效果或重置读取周期。其余 25 声明不因此授调用权限（包括未证当前输出的通用 operation receipts）。历史实际结果继续前需独立当前 authority。
- rejectOriginal 永久 halt；summary() 只读计数。
- read-work-authority.py ANCHOR METADATA STAGE：明确选中的本次全新 canonical 0700 私有 root 下 anchor 0600、同物理 SQLite DB 的 mode=ro/query_only 单读事务，仅读合成项目/真实单角色/原需求/原 work actor/全 scope/实际 verified proof 指定 metadata 投影/launch+transport+turn/真实 sealed plan 和 accepted launch/实际 direct attempt/原成果及证据/限定 agent_items、唯一原通告。返回 safe digest/ID/state 投影（非原正文/凭据/原请求日志）。SQL column/语法已独立内存编译，尚未在真实 Work DB 行上运行。禁止用于任何旧/未知根或日常 DB。
  - ANCHOR 是实际阶段 facts 的只读保存，不是拟造受理/计划/资格。必需 fixture/runRoot/userData/database{path,device,inode}/hostIdentity{instanceId,pid,startedAt}/projectId/teamId/leadId/leadRevisionId/workId/requirementRevisionId/requirementDigest/target/originalProof{id,digest}；execution 另 planId/planDigest/preparationTaskId/prepareId/clientRequestId。从下面实际 callback 或真 App 独立观察得出。
  - METADATA 是协调者已核本次实际私有 native file 的安全 device 投影：{schema:1,deviceId,path,device,inode,size,mtimeNs:"精确ns",actualOwnPhysicalMetadata:true}。本 reader 只 lstat 校物理 inode/size/mtime，不打开 .claude.json、auth、provider secrets/Keychain 或凭据。原 nativeMemory 实际目录须确证存在而且空，无其他 state/workspace。
  - STAGE 只 preparation / work-execution。root 真实 scope 守卫负责当前物理 PID/birth、实际源/包、当前有效配置与正常连接。返回 ready:false 是不许可；实际合法异步前置只能在同原已接收 ingress 内有界等，绝不重复 model/业务。
- source/src/main/core/agent/dev116-a005-single-document-observed.ts：原 DEV115 helper 的私有衍生版本，仅原 BotHostTools.list/call 实际正常透传、真实 witness（不改列表、args、授权、实际 result）；实际 managed_context.launch_observed/turn.dispatching 原 event witness；phase 增同原 DB 物理身份。不得在未 verified 的 qualification 后调用。
- source/src/main/core/agent/dev116-work-witness-writer.ts：createDev116WorkWitnessWriter(runRoot,{authorizeStage,assertScope})，生成 armStage/observeNativeWitness/observeHostCatalog/observeHostCall/assertScope callbacks，写新 0700 私有 scope 0600、独立顺序、hash-chain/exclusive-link 原 witness，无 overwrite/secret/外发。真实调用由协调者同一 fixture afterVerified、同真实 DB/Host 所有对象接上：runA005SingleDocumentWork(context,{...createDev116WorkWitnessWriter(context.runRoot,{authorizeStage: actualCoordinatorAuthorization,assertScope: actualScopeGuard}),mailWorkerPath: alreadyVerifiedExactPackagedResource})。actualCoordinatorAuthorization 必须先验来源和本次真实用户授权确定，不由 writer 生成；在实际真实 scope 下正式开启一阶段前做本地/relay 守卫。未授权阶段只做静态／无网络，不冒 native。
- App 方案若无真实 HostTools observer，可用上述 actual static descriptor projection 与真实 App 的 DB managed_context.launch_observed / managed_context.transport（确切 frozen role SHA+同 profile qualification）/scope actor 与实际 outbound descriptor 完整一致联合，不把静态分支假 fixture 当运行权限。

## 可重现的纯离线检查

在本私有 root，使用实际冻结源的 3 个投影 dev116-work-descriptors.ts、dev116-work-role-projection.ts、dev116-work-offline-fixture.ts（最后一个含纯合成固定 role/实际源生成的静态 descriptors；不是任何真实 native/system 或用户角色）。用已装 esbuild 离线 bundle 到本私有 root，分别在空独立 HOME/TMP/env 下运行 pure Node。node --check 分别检查两个 JS 模块；node work-policy-test.mjs 35 项离线通过。python3 schema-source-offline-check.py <冻结DEV113-manifest> 内存56真实DDL、41 SELECT；python3 -m py_compile read-work-authority.py。私有冻结 source tsc --noEmit -p tsconfig.node.json 已通过。不要运行实际 helper、reader 或 mode:'live' 来验证以上准备。不得把离线 synthetic approved 或测试 ID 当真实许可。

本轮无 App/native/真实 DB/真实供应商/账号/权限/项目/外部，只有本次新私有代码、空内存 schema、纯合成对照。未改公共生产/账/Git，也不访问原失败/未知根。后续按新冻结 source/新真实资格和 exact Work carrier 证据复核，保留全部原红。
