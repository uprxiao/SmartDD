# DEV13 / DEV14 · 独立最终本地 U/I 定向回执 A

## 结论
- DEV13 40次选择，28绿，12原红（7次夹具/时序、5个B080 timeline真实产品红）；去重判据33=28绿/5红。DEV14相同原fixture回放5红+1原绿=6/6，另冻结原R32 2/2，合计48次、36绿、12历史原红，5产品红精确修复；非筛选项不计正式跳过。
- **既有纯U/I A012/A013/A020/A024/A094 原body同例复验，5条不新增/重复计。** 其他A036/A042/A105/A106/B080仅部分本地层，整例不计；未声明187条通过。
- 实际服务/SQLite/本地文件/真实无害 Node 子命令；controlled Driver/native/ACL/drain/professional 分层。无真实App/UI/日常账号/provider/外网，实际自主模型和E/S不冒充。

## 冻结与清理
- DEV13 manifest 40b1bddd9870e722acac97f569ca47fa11fc0948a677deda32237d8260cdd0f6，271+19全核；全4724原路径，私有最终仅3测试文件不同。DEV14 manifest 12cbbf29ac4a1b263c101b5dcb38a998e9dc934e3b028ee81e774775cd94bfe0，271+19全核；回放后恢复原测试，全4325私有路径与冻结完全相同。
- DEV14完全相同整源fixture SHA b88e48304d6ee94b3049d569c0b8e557fb8488726490da934168e248b09767fe，含第5个修过事件名的真实unconfirmed fixture；前4和原完整对照body不变；R32原冻结测试不改。
- 全部10个专属runner wait，未超时；原测试finally/afterEach释放独立SQLite/受控Driver等。ps系统进程列表沙箱拒，未升级；专属原件/日志留存。

## 正式ID逐原步骤及层级

| 原ID | 必需层 | 本轮状态 | 整例 |
|---|---|---|---|
| M17-A012 | U/I | U: PASS；I: PASS | 是（既有复验） |
| M17-A013 | U/I | U: PASS；I: PASS | 是（既有复验） |
| M17-A020 | U/I | U: PASS；I: PASS | 是（既有复验） |
| M17-A024 | U/I | U: PASS；I: PASS | 是（既有复验） |
| M17-A094 | U/I | U: PASS；I: PASS | 是（既有复验） |
| M17-A036 | U/I | U: PASS（安全谓词/一次上限/原据）；I: PARTIAL（Host及实际调度；自主自动请求未观测） | 否 |
| M17-A042 | U/I/E | U: PARTIAL；I: PARTIAL；E: NOT_EXECUTED | 否 |
| M17-A105 | U/I/E | U: PARTIAL；I: PARTIAL；E: NOT_EXECUTED | 否 |
| M17-A106 | U/I/E | U: PARTIAL；I: PARTIAL；E: NOT_EXECUTED | 否 |
| M18-B080 | U/I/E/S | U: PARTIAL；I: PARTIAL；E: NOT_EXECUTED；S: NOT_EXECUTED | 否 |

### M17-A012
1. 同一合法原 scope、真实 prepare/DB 行、原 key 同意图返同一 prepareId；实际默认 fail-closed 亦保留原键。
2. 同键异 digest、伪造 prepareId/intentDigest 拒，原收据不变。
3. 另一实际 Work 或错误原入口查/接受拒；不可信 IPC 不能准备/读/确认。
4. 独立 Work 同内容另键/另 prepare；两准备并存，0 WorkRun/0 capability_runs。
- 未证/边界：合同 U/I；肯定 preflight 合成，实际默认拒绝，无 native 获准。
- 证据：pure-launch-driver-replay；原命令、原件及SHA见同目录JSON。

### M17-A013
1. 实际 SQLite 两连接竞争同原准备；第二已进入实际事务 BUSY，同键返同一 accepted；1 WorkRun/1 snapshot/1原受理。
2. 提交前异常和实际 SQLite trigger 提交边界拒；WorkRun/plan nodes/snapshot/actor promotion/events 全回滚，原 candidate/Work/准备保留，0 实际派发。
3. 受控提交后丢响应，按原键查并重放同收据；禁止另键重发。
4. 重开实际 DB 查原收据，1 Run；独立默认前置拒0 Run；合法重封存唯一。
- 未证/边界：真实持久化；合成肯定 preflight/故障控制，不声明实际 native。
- 证据：pure-launch-driver-replay, pure-plan-and-unknown；原命令、原件及SHA见同目录JSON。

### M17-A020
1. 同一真实 BotHostTools 正式计划入口提交原十一负例（自依赖/循环/不存在/悬空/缺交付门及完成覆盖等）。
2. 各规则具体拒、原 candidate 保留、原合法 sealed plan 不变。
3. 非法/无当前交接的执行领取拒；实际合法 M14 接受仍受原票约束。
4. 改原合法对照，经正式 Host 路由受理并重新封存；未由宿主替负责人拆票。
- 未证/边界：实际 Host/SQLite；当前原生资格/动作证明用合成 fixture。
- 证据：pure-plan-and-unknown；原命令、原件及SHA见同目录JSON。

### M17-A024
1. 真实 Bot 原交接与 M14 DelegationService/AgentTaskService SQLite 同合法派活 key；完全同合同重复返原收据。
2. 同票同 key 异意图冲突，原事实保持。
3. 提交后受控丢响应，按原 key 重查原 actor/attempt/child；未换新 ID。
4. 核 M14 relation/attempt 及候选 HandoffReceipt 各唯一；子调度缺准入，0 child native turn。
- 未证/边界：合同 U/I；实际交易，受控当期上下文/丢响应。
- 证据：pure-plan-and-unknown；原命令、原件及SHA见同目录JSON。

### M17-A094
1. 仅测试第四独立 adapter 注册 id、显式 ask tier/capabilities/exe digest；实际 AgentRunService/Registry，不改 Bot 业务。
2. 同静态角色、实际 current MD 和恢复/换版，native-persistent/controlled-reload × notice verified/none 四组合；原生自行压缩事实/通知为合同要求替身。
3. 实际 effect Gate、原 receipt、旧版失证拒/无通知合法继续；原键只1业务回执，UNKNOWN 同Turn；无 host compact/动态 append，缺 proof 拒。
4. 普通任务对照不附 managed Context；独立第四 tier 根测试回归。
- 未证/边界：合同 F10/F11 指定仅测试第四；结构不代表未来真实第三方/原生压缩兼容。
- 证据：pure-launch-driver-replay；原命令、原件及SHA见同目录JSON。

### M17-A036
1. 真实 AgentRunService、AgentTaskService、Delegation/Admission/Resource/Budget/Lifecycle/HostRuntime，受控 startup TIMEOUT/EXITED 无 run_id/native_turn_id/started_at/turn dispatch；实际原 terminal通知一次、budget cancelled/not-issued、exact release。根测试另覆 REJECTED/UNSUPPORTED/OPEN_FAILED。
2. 当前 Host state 中准确 safeTransientRetry；异输入拒。真实 Host prepare_reattempt/dispatch，ordinal2 同 inputDigest、同原 child/delegation、新 original turn/attempt。
3. 第二明确临时错误终结，2次 startup/0 native turn，原两预算均 cancelled/no issue，第三拒，0 专业审核 FAIL 行。
4. 受控 REJECTED、实际 host budget 到限、已发 turn 的 UNKNOWN，均 no safe retry；原 key 回查无新 relation/attempt，预算无新 OPEN/预算，UNKNOWN 原 issued 留存。
- 未证/边界：本地受控 lead 经实际 Host 接口发起第二步；未观测真实自主模型自动再试，不计整条。无实际 native/ACL。
- 证据：current-core, integrated-retry-selection-fixed, pure-plan-and-unknown；原命令、原件及SHA见同目录JSON。

### M17-A042
1. 实际本地 Node comparator 私有 WRONG exit3、EXPECTED exit0、空脚本 exit0；实际 M14 TimelineProjector/AgentStore 收受控转发原输出，完整 raw>1.1MB/17k SHA、缺输出/截断 incomplete，raw other 不擅断专业。
2. 真实 quality Gate 未因 raw zero/no check通过；受控语义适配器引用实际红原件，2 observations/1实际 operation，专业 FAIL、依赖不能预留/最终不 ready；篡改 current原件拒、恢复原字节。
3. 实际 M14 completed text 和 transport completed 均不能改 validation FAIL；同 Work 其他 actor 不能注册原 scope raw。
4. 独立 node 通过实际 local 正 check+受控语义适配器 PASS；不是同规格当前完整修复。
- 未证/边界：本轮未独立全面复验同规格过期/skip/目标错/补足后最终通过；无真实 UI/原生独审，受控证据不是实际 provider。
- 证据：current-core, independent-raw-result, timeline-exact-replay；原命令、原件及SHA见同目录JSON。

### M17-A105
1. 两实际 M14 child/task/attempt；第一受控 driver 完整1,200,075B、真实 AgentStore artifact/原 tuple revision1/精确 digest。原实际派发 lead list/manifest/37页<=32KiB exact bytes，37 distinct receipt/event，不消费；同 Work 另一 actor list 空、manifest拒；未有 release/drain不消费。
2. exact terminal + original budget/admission release/drain后真实 HostRuntime reconcile机械 terminal消费；重复 observe/consume同一收据，异 consumer拒，消费事件唯一。非模型实际读取/专业通过。
3. 物理原件改动→current false、manifest拒、同 tuple 降缺证；恢复同 raw/digest。消费历史保留且 current verification false→恢复；删原 release event（回滚）证明当前 consumer false。第二实际 child仅 streamPartial/unconfirmed，虽 transport completed仍 incomplete/no consumption。
4. 另实际 raw register一个原 operation、两逻辑 observation，重复同 receipt/DB唯一；30+8 页原 operation ref不重复；raw other 和专业证据分开。
5. 本轮没有重启后原生模型唤醒和用户 View 全链；历史/当前真实 authority 可核。
- 未证/边界：缺同 task 两真正不同 resultRevision 及乱序、真实模型唤醒次数、重启及 View 专业状态全链；无真实 native/系统 ACL。
- 证据：current-core, independent-raw-result, timeline-exact-replay；原命令、原件及SHA见同目录JSON。

### M17-A106
1. 实际无害 Node exit3、完整受控转发 M14 raw；实际终态 completed/完成文字不能改引用原红件的真实专业 FAIL。
2. 实际依赖节点拒领取，独立 node 真实 local 正 command＋受控专业语义 PASS；实际 scheduler另验证两独立 child 可运行；不宣称真实原生专业任务。
3. 实际 reserveReattempt 在受控原权限拒时对改变说明拒；未发送被拒任务，REJECTED/UNKNOWN不得换路重发。
4. 两明确未发临时故障一次原 child retry，权限/预算/未知原键回查不增；专业缺证不 PASS，用户处置未测。
5. 核原 delegation/task/attempt/key、terminal/admission/budget；原件当前完整性和历史消费分账。
- 未证/边界：实际 native/ACL/真实无关独立 Work 专业结果、用户处置后的实际合规恢复/新版本未测；E未执行。
- 证据：integrated-retry-selection-fixed, pure-plan-and-unknown, independent-raw-result；原命令、原件及SHA见同目录JSON。

### M18-B080
1. 局部实际 actor/task/run/turn/private scope及冻结 model/effort selection守卫；跨 actor raw/result拒；无实际本机配置和原生资格则启动拒。
2. DEV14 R32 真实选定官方 method 完整包 digest/各准确 bytes，必需 SKILL/CHECKS、其余可选；未选包不暴露且变化不影响已选，选定 LICENSE 篡改全包拒；optional full/reuse、旧 generation拒及未获权限拒；Host受控并非实际 native ACL。
3. 同原文件改动/恢复、同 Work 不同 actual actor隔离、generation旧回执拒；不同真实 Work 原生连续/新会话完整材料版本未测。
4. 原命令非零与完成文本/transport/专业FAIL分账，原 raw vs summary，领取分页非消费，exact terminal 后机械归账；缺原件和 partial不通过；DEV13 5项 timeline真红，DEV14同原 fixture 5红+1完整对照精确回放6/6。
5. 真实 raw details API/分页与同 Work角色隔离，依赖 BLOCKED，独立 local正 gate推进；无实际 UI/S及真实跨项目原生 ACL、用量/效率体验。
- 未证/边界：本地子域证据；真实配置/native/ACL、真实不同 Work 和 App View 未执行；不以 Host读取完整包证明实际加载/使用，不计 B080 整例。
- 证据：current-core, independent-raw-result, independent-timeline, timeline-unconfirmed-fixed, timeline-exact-replay, r32-exact-root；原命令、原件及SHA见同目录JSON。

## B080 DEV13 五产品原红 → DEV14精确回放

| 实际留存标志 | DEV13 truncated / searchIncomplete | DEV14 truncated / sourceIncomplete / searchIncomplete |
|---|---|---|
| native-receipt-incomplete | false / false | true / true / true |
| output-truncated | false / false | true / true / true |
| stream-partial | false / false | true / true / true |
| stream-truncated | false / false | true / true / true |
| unconfirmed | false / false | true / true / true |

完整对照：短完整未截断，大实际完整artifact preview截断但tail可检索/searchIncomplete=false；实际原件改变→true且无假尾项，恢复原字节后恢复检索，DEV13/14均绿。

## R32 局部新增回执
完整选定冻结官方 package digest/逐文件 SHA 与 bytes；必需SKILL/CHECKS，可选附属仅提供不计读；实际同binding全文/显式reuse分账，旧generation/无许可拒；未选scope拒、未选改动不污染；选定LICENSE改动整包拒，无资格native仍禁止。
- 未证：多真实原生 effective路径/两包同真实任务、原生实际加载使用/权限、真实专业结果未执行。

## 逐runner原始路径/SHA

- DEV13-A-final-formal/current-core：exit=0 selected={'passed': 7}；stdout 75d408c69c984c04373b1f0f63bd8f6f047940d5f8a28e40ea970a35a83cdb4c；vitest fe00260906d5157a2ca3e9d6d6ae1c1d6c414e68dc8e3982a8ac3eb8f7187105；fixture {'src/main/core/bots/plan-service.test.ts': 'fc45ef8ff7ac28fce863372a78f32ac3d40495a79648ba30a6130e48895b6260'}。
- DEV13-A-final-formal/integrated-retry：exit=1 selected={'failed': 5}；stdout 20fcc0b01bb662e1690d63fc7bc8992513f37ea1881e4322dea98bf02f755d84；vitest d38b99fd3c76139004ef6e64efd6374cfe10de9aeb4f29158d665ae33bfcb29f；fixture {'src/main/core/bots/plan-service.test.ts': '30048b440b999cd28599dafed381d6ff7188d39e172ede0e35d9b20d4083b0d2'}。
- DEV13-A-final-formal/integrated-retry-selection-fixed：exit=1 selected={'passed': 4, 'failed': 1}；stdout 263cf835657b916afcd45da9707254150f2a2896a4d6d7d2a4166c7ce2bde360；vitest 3e3bb27c2a6343e77394e4f272c5821fcc65b39e648b32a3dde45cedfd3c38dc；fixture {'src/main/core/bots/plan-service.test.ts': '9139d8b0102c8967aaa5979eb452c3eef72f825e376cba56c0aa712a8b2e0058'}。
- DEV13-A-final-formal/pure-launch-driver-replay：exit=0 selected={'passed': 10}；stdout 0e861ce2d0dc356a9fe55c7b082373f709976d01d5d8aa283a1fbf886267f012；vitest 41b443b119ac60bf24a1e6124d5d8bca738c2e97f2e86d6eb429f819ec71dec2；fixture {'src/main/core/bots/work-launch.test.ts': '4b049f594305f37cd357b48f49a8118718ab727c65b8a3f21e09ec75ce64e3f4', 'src/main/core/agent/agent-run-service.test.ts': 'b5ce2db60cf3167a1046e531049267e8a6accb4cbbbc9905f5bf0ed1f68d0e34'}。
- DEV13-A-final-formal/pure-plan-and-unknown：exit=0 selected={'passed': 4}；stdout f7004270dbcf12e34de5a2ae99ed678d19ba483162d3e57c78a8d6a085e7218f；vitest cde3225108c196b6a390d0a7b0b8505fad154da00ff8242bd2f4a2750eb4ceda；fixture {'src/main/core/bots/plan-service.test.ts': 'a4924e2cc00a2c0f1a91b561bb271cce65d0f57b363da8bad80189c5b8846359'}。
- DEV13-A-final-formal/independent-timeline：exit=1 selected={'failed': 5, 'passed': 1}；stdout 64f44aacbbd89a717b75c89632559cd8d558268f46194dbbbb337f10d0bbb716；vitest 4a1444fad2e46c14acf387afbfdd6395dc9197de7ada7997b84e8b21b9086183；fixture {'src/main/core/bots/plan-service.test.ts': 'd3d7be1fda680333ac9ab706f64e4c1a7faf6f3de4f6103a686e066646115537'}。
- DEV13-A-final-formal/timeline-unconfirmed-fixed：exit=1 selected={'failed': 1}；stdout 6fcd2363fb5ceff923b22c04fc697ff750d467df85951c19fe814d47d67a34a6；vitest b6198b63099718103c4ea9f014d8b7c2e539a4949964202f7b2469fb7a45a8b5；fixture {'src/main/core/bots/plan-service.test.ts': 'b88e48304d6ee94b3049d569c0b8e557fb8488726490da934168e248b09767fe'}。
- DEV13-A-final-formal/independent-raw-result：exit=0 selected={'passed': 2}；stdout f5f98c295e82e4946da8fd23fd114cf477e7475c7af7ac55988c17a41f30e1b5；vitest ec1b817761e5f196881da9edc2eb71dec523b2708c21ee00a0dad8414c45b584；fixture {'src/main/core/bots/plan-service.test.ts': '4478987b81c5c2da133e73c7eb9e581b42952739a3b9209ebdd02177553f9e8e'}。
- DEV14-A-final-replay/timeline-exact-replay：exit=0 selected={'passed': 6}；stdout baadebcb6c7336e5dfec07fc20a6abaef8815795d9578b72693d264c8c649ebf；vitest b86c44425c90bfbf5254d89db45e315d691079a70527fcacd1fb65d041e1ac43；fixture {'src/main/core/bots/plan-service.test.ts': 'b88e48304d6ee94b3049d569c0b8e557fb8488726490da934168e248b09767fe'}。
- DEV14-A-final-replay/r32-exact-root：exit=0 selected={'passed': 2}；stdout d60b8baad2efbf25fe466afbcc55de0869630631345154d6439ca2a6d6b07543；vitest e937096e1701e5c0f458ee3d592e3ad41a0f7fdc47c7c6dee8a534b7962b9474；fixture {'src/main/core/agent/managed-context.test.ts': '71e2b37515384f8b63fe41d0af29ddf3130f7d1b442b46c28eab029dfdcbf320', 'src/main/core/bots/plan-service.test.ts': 'f50c661841f990e76fc3b8afec4585126adfb561c92134c421b9218e6a35292e'}。

## 六实际原件

- DEV13-A-final-formal/independent-raw-result/actual-originals/actual-assistant-original.json 1200075 bytes SHA 061b7820ba517d2c78420ed0fc1d3a2e06f546b94a86381b32de340b3eda8cc9
- DEV13-A-final-formal/independent-raw-result/actual-originals/actual-negative-large.original.json 1100440 bytes SHA 3ab58aacd593e97e907ecbe5b10a84751c5570bdd6b0ad589387da0b3576ec78
- DEV13-A-final-formal/independent-raw-result/actual-originals/actual-positive-medium.original.json 17445 bytes SHA 62d4c54a78ee25c22482e0c0d1aa60bfa965f73a658531036228b379fc0151b0
- DEV13-A-final-formal/independent-raw-result/actual-originals/actual-result-records.json 10608 bytes SHA d0e14dbd8952d056595a4ec704eb86b391147bc9b2c665114735f48dc0b794f4
- DEV13-A-final-formal/independent-raw-result/actual-originals/large-native-raw.json 1100382 bytes SHA 77597b2676b3c5d5243460da7a362b0d451568bc563259227d402bc5a5505631
- DEV13-A-final-formal/independent-raw-result/actual-originals/medium-native-raw.json 17384 bytes SHA de84696a74126fca72a158f5f0119ebc1e5e152020dcab9b79f00184c26d56f4

全部业务原键/回执、五项修复前后、七夹具失败原件索引、各测试体SHA与原始堆栈见 JSON。
