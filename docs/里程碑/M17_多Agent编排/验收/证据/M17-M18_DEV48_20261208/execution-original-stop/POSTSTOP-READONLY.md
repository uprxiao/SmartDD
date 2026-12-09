# DEV47 A005 同原已资格桌牌 Work：真实受理，安全止于执行请求本机拒绝

## 判定与原件

保留原隔离执行驱动实际 exit 1、App 正常 exit 0。没有重启 App、重放原键、启动新 Work、更换资格或再次执行任何供应商调用。真实原预检与唯一当前版本受理成立；正式模型执行、文档、自验和交付未完成。**M17-A005 仍为 PARTIAL，M18-B022 仍为 PARTIAL，整条新增 PASS 0。**

- 本轮唯一批准标识：DEV47-same-qualified-host-original-desk-execution-7e1665ea；全部 17 项私有驱动冻结文件重核一致。driver-freeze.json SHA256 9548000cad55b1cb82d697a7d3e618bd78003ff4c8c6b2b903b1794dfb2449bc；实际 driver 7b9088ac941d87cc63ce4940babfb030828f43b52febe8b1cab5b5d109f1e6c9。
- 生产冻结 DEV47 manifest SHA256 ced8bbe165de7c394dda57486fc0c89eac0cc208cff7ccdae960beebd7699812；真实 app.asar e9dc21c15136e43af0519c4b5e8492f3ee5d1edcf2b7eeb004098aaba51cf98f；exe 6d2b6bd2cc01c08d2f6510447cb6505edfc1a16d745bb3c6c0d758149bbec96d；现行实际 host 7e1665ea8ec9167b7c027da65e5cb0a66e17af8c7b022036c3db5e0b9c0c9050。前置对同一生产包与全部冻结源核过，未更换。
- 本轮实际 App 使用此前已独立真实资格验证的同物理测试 Profile（不复用日常）：原资格 c1c642c3-9cea-4b02-ba0c-4e66de381cf0，证据 SHA256 59dee36270b1d5ba436a4be0eef751eed720ce04061dd696bb4dfa3f2f1f6ad7，当前 host、CLI、配置与已核模型相符。关闭后唯一该 host 资格仍 verified、uninvalidated，原证据摘要重算相同；本轮资格、普通问答、需求准备及供应商正式执行均 0 HTTP。此前原 DEV47 资格轮次为 27 HTTP（20 完整 200，7 已知完整 400），本轮无重发。
- actual/result.json SHA256 5e9247853eae4e47d5103e78b84e67f844c6c2160b657c92f0d2a2b0e1a1318e；保留全部原 steps、错误、原接收/外发元数据、截图、退出及原输入回执。独立只读 poststop-readonly-audit.json SHA256 c25a59e03c58928f7f8c92629a66f843f3716033c7f634055f4c5871df3cb32a；resource-release-independent.json SHA256 b0ec956bcea37a97b760eb2e6e58f592137e70025c1f4149172b7fb6f95edd78。

## 真实 UI 受理、实际原绑定与失败时序

|证据|实际|
|---|---|
|旧业务前置|原合成短概要问答，无 Work/WorkRun；同桌牌 Work 原 v1 为左侧，真正用户补充 v2 为右侧、唯一实际 v2 确认，原真实 validated 单节点/text/markdown generic v1 候选与完整 AC1 精确文字在 DEV47 页面可见。无方法/项目授权/强制独审；未重做任何上述业务。|
|真实 UI|04 截图原当前候选及“运行启动预检”；05 截图实际原 prepared 状态、10 项原检查（9 verified，1 required-methods not-required），未产生 Run；真实点击“确认启动”；06 原 accepted、原 receipt 和运行中状态，重复启动控制不可用，未重做动作。|
|实际原受理|Work 27c8bf48-c546-4983-99dc-939b894d0611；原当前 V2 8c68856a-0b87-40b5-8f2d-f4f2419130ae、原确认 d8fbe276-63c0-4b39-8384-60bf6bc609d4，原候选 ce02579d-9a46-491d-bb6e-20b28d0dfb50 sealed 同 Work。唯一客户端原键 18b1d98f-f534-439b-984a-91acbec7b2ca，prepare 85f4f674-9fcd-498a-ae5e-18c752ce2cb7，accepted receipt 6c5a153e-3887-408c-a45d-05a441e2b26d、唯一 WorkRun 4a4e6786-425c-4a97-b04c-c98393a3282d。|
|M14 原调用人|仍原 actor fc5319d4-2ce5-451e-8a9b-1eb57b76a868 / task db30dda1-d812-40ec-8f72-ce1de941a609 / sole lead 884c8790-4dbb-4bcd-b366-3e91907265d5；被提升为 accepted。实际新 capability Run 2485cee8-7e66-4234-b5c3-a8ade41b2b30 generation 2，原 binding 6b498dd0-2686-4d06-8151-6a73b3453e4a、原 native ID f9732c02-6d77-4409-aaf6-78e5cf78f271，原预准备生成1 已正常结束。seq97 当前真实 qualification 摘要；seq99 传输原 native ID（本轮 transport 的 nativeConfirmed=false，不声称新生成完整确认）；seq100 resumed=true，seq102 原真实 new turn.started。实际新 turn 85ce1466-e584-4be9-8964-5f8cfca0687e。|
|本机拒绝|08:18:16.513Z（UTC）唯一第一正式 inbound 请求出现；本机独立测试 relay 返回 HTTP403，reason not-authorized-exact-model-tool-phase-or-immutable-content，bodyForwarded=false；upstream ledger=[]，unknown=false，无实际上游 HTTP / 响应 / 费用证据。拒绝发生在任何向上游记录或 https.request 之前，不是远端供应商认证问题。|
|原真实结果|08:18:16.487Z M14 turn.started，08:18:16.521Z seq106 真 ended failed；原真实错误 code “Failed to authenticate. API Error: 403 Independent test scope not authorized”。只有4原 item（输入、2 error、原错误 assistant 文本），没有任何正式 tool call。因此 assistant_message completed 或 SDK 另一 error code success 并不代表业务/模型成功。原 M14 发行已经跨宿主边界，不是 M14 not-issued；外部供应商却明确未发行。|

实际 `actual/01` 只说明同合成项目唯一成员页面及隔离项目，当前真实资格的证明使用真实前置、生产读回执和原 evidence digest，而不从该画面推断已验证。其余三图已逐张实际检查，仅合成业务；failure-4 图为 06 同字节。

## 原 guard 拒绝定位（不扩大权限、不重放）

精确拒绝类别为冻结 driver.mjs 的第二层 payload+owner 复合门，第一层 POST/允许路径/公共测试 token/phase/大小/JSON 暂未触发不同拒绝类型。第二层以 OR 合并四谓词：原限额/阶段、到达阶段是否变化、exact payload、实际 owner/qualification。原安全拒绝只记录复合 reason，故**不能事后声称命中确切子谓词**，也不能声称实际 liveOrigin 的那次查询明确通过。原拒绝 raw body 未保存、未检查；未查私有完整 native logs/真实凭据。

只读核查已经确认本次原正式额度 0/50、仍为 work-execution、原 guard 未关停之前投影可核、当前唯一资格真实；生产 acceptWork 事务先提交 accepted，再 afterAccepted 激活。原 owner 与实际 capability run 在拒绝前后具备可重算的 exact same owner 投影（seq96 preparing、98 active、99 transport、100 session_ready、101 dispatching、102 started、106 failed、109 stopped）。投影满足相同冻结 owner 谓词，但不能回代真实当时 SQL 或未留存的 body。

一个具体的**本机夹具兼容性风险**已离线重现：真实原准备回合 seq receipts 中有6条实际完成 tool_call，其中 ordinal10 原完成的 `mcp__wy_ac7ef208bf551cb9__wy_work_submit_plan`、原 nativeReceipt.complete=true，payload SHA3 1C59F9E36A0D39106752C165B2BB8574282F124B3C12ACEEFDB58FD659E29EF8。本轮确实恢复该同一个原 binding/native session。未修改的 `transport-scope.mjs` 的 `privateDynamic` 递归遍历消息历史中的 tool_use，并依据当前执行阶段判定名字。以合成文本和该原实际旧 tool 名（不是原请求 body）离线对原同谓词核6项：空历史正式样本通过，历史合法输入名字通过；原 submit_plan 在准备阶段合法，正式新动作正确拒绝；同名字放到旧历史样本中也会被原执行 payload 门拒。这个风险可能解释本机原拒绝，但无法确认实际被拒请求含这一历史表示，或是唯一原因。原 guard 未放宽、未写回生产、无任何实际重试或请求发送。

## 原 M14 预算、排空、工作状态与独立物理资源

- 真实 seq106 原终态回执 m14-turn-terminal:85ce1466-e584-4be9-8964-5f8cfca0687e:106；raw terminal digest 按原 M14 identity 独立实际重算 88f9b1b2e197fe9b3ddd8b6edbae8a9fecbd578199b11b24400d9d2507b9e348。
- 同原 admission 9bbf2dca-8c11-4586-b6ba-19c8e564dee1，seq107 的原 release，state released，5 原布尔均 true。release 当时实际 native Run active/idle，不替换为后来 stopped；production 原复合 digest 独立重算 b527850c721dd068e6e4bfa5b85b649785eb5a558a78f440260af60953db0764、drain digest 9df49025a6b75c6a50ed453fa5a20a4826cdfc4e1ae056476165d061200599ca，resource digest c03339dea76d1e4e51db37ae95db2b59ee05eaf190444387c6851b68ff4ecfae。
- 同原 budget edf6d160-2e2a-47d1-802a-62bdb85a4f98 settled、issued-terminal、原 raw M14 terminal digest 完整一致；tokens/estimate/charged/currency 均 null，usage digest a8deab292a0d3445a8c1cfac578741989ab62256a3d99aa374134baf4dfa9192。两笔管理回合原预算均 settled，不能宣称支付/费用硬限或真实供应商计量。
- 保留业务实际状态：Work accepted；唯一 WorkRun running version=2、ended_at=null；节点 revise-card-text 当前 seq326 gate NOT_EXECUTED（尚无实际尝试）。原物理库确切1 Work、2 requirement revisions、1 confirmation、1 plan、1 launch、1 WorkRun、1 actor、2 原 tasks（先前真实群任务+原负责人任务）。0 executionAttempts/封存 artifact/actualResults/operationEvidence/handoff/review/子委派/应用调用/私有经验提案或记忆；没有真实自测、原完成回执通知及交付事实。不能把物理资源排空当业务结束，也不在本验收更改/恢复其真实已接受原键。
- 原同合成物理 DB 关闭后独立 SQLite URI mode=ro&immutable=1。审计前后 inode/device/大小/mtimeNs/ctimeNs 完全不变；没有私库复制。原 DEV36a、DEV41（DEV40b）旧历史原件摘要 a92f08360e5f11fde415ed413807eb5c007f0016e88f140cdb91bb530ff325e0 不变；本 Work 原需求/候选/准备/群/成员/原 binding 及物理 marker 的 immutable digest e47eaf46d4c47c59a752364fe74e32222b625e438397408f7e639031dda77628 不变；之前13原 Work events prefix dbc87395269c9ae64a423ada0247c7368d7081c52b8f5abc6b1d6bb97b12a835 不变。只允许本轮真实原受理/新 M14 终结的新增，不宣称已受理 Work 本身未改变。
- App PID35041 正常 exit0；原 native CLI36914、bridge36921 生产 ledger exited；本机 test relay34804 随驱动退出。独立只读 ps/lsof 四 PID 均不存在、54905/53030/53023 三本轮监听均释放，无 WAL/SHM；实际 active native runs、active native activity、原 Work admission、原 group admission、unknown 原 turn、pending cleanup 均0。UI/供应商/物理库资源已归还。未触其他进程。

## 原用例分层及剩余

|原 ID|实际可归账|不能归整例的原缺项|
|---|---|---|
|M17-A005 I/E|原真实纯概要问答无 Work；既有真实自然选择单负责人/单文档节点/必要方法不需/0强制独审；真实用户确认正确 v2、预检与唯一受理、同原身份启动，必要权限/版本/资源/预算门。|真实执行、自测、当前合成文档按精确文字封存、同原完成终态通知与交付未实现于本轮；实际局部不能等价为非研发轻量闭环通过。|
|M18-B022 U/I/E|同原 v1→v2、唯一当前确认、启前无 Run，真实计划预检与唯一原受理，原 WorkRun 当前内容，实际重复启动按钮已无。|未重新操作原 v1 非当前原生选择/否决，也未实际提交重复确认或重复启动来证明业务幂等；保留早期相应 U/I 证据但整例不记 PASS。|
|M17-A065 / M18-B047 局部|真实宿主两笔管理回合状态、原终态和排空实际收据。|无真实 supplier fee/usage、预算限制完整及跨任务/并发断言；无实际自然经验候选，不计记忆/预算完整。|

## 安全归档边界

精确 whitelist 列本次冻结文件、实际错误与合成 UI 图、独立证据与纯读脚本，不含原实际 DB、整目录、凭据、安全存储数据、私有完整 native logs、被拒原 HTTP body 或真实账户。保留两先前真实轮次及其独立 whitelist/原红引用（DEV44 准备至 validated label；DEV47 真实资格后原 reveal 包装错误，均此前已归档）。本轮只读 poststop 审计第一次在 scrubbed PATH 不含 node 失败 127，没有任何 SQL/业务/外发，保留该空 JSON/错误日志；随后使用已知绝对 node 路径同脚本只读核成。独立只读模块 readonly-original-scope.mjs 仅在原17冻结文件之外复制原原件并追加 scopeSnapshot export，精确原 SHA 不变；不执行原 driver、未动生产或实际原数据。当前不得按此报告自动继续、重试或启动新 Work。
