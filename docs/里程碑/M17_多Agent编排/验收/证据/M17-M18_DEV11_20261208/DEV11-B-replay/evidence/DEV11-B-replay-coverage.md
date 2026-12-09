# DEV11 B 独立正式定向复验（仅 U/I）

冻结 `DEV11-source` manifest SHA `0df0242de387b7718ea6fe164719e6ce9806065332f1f8394ea625657734513e`；256 overlay + 19 approvedAssets 初/末原源和私有执行源均匹配。16 组 **35 tests = 33 通过 / 2 实际业务红 / 0 跳过**。不新增完整正式通过 ID。

## 每条实际与未覆盖

### B031 — U/I 局部复验通过；E 未在本组执行
原冻结 collapsed 三控件 2文件中的原断言；当前 drawer store 原行为 adapter（唯一 portal/maximize/restore/收复右栏保持 drawer），另以实际 Workspace+BotGroupWorkspace+GroupMessages 和真实注册RPC/SQLite 验证新 CSS flex-column/overflow hidden、群内容 flex-grow 1/min-height 0/height auto、实际消息不遮盖 DOM 结构。
缺项：真实打包App双尺寸/浅深色几何、真实标签关闭及运行中其他Bot；jsdom CSS computed/合成980宽不能等价。原DEV10 stale drawer getter失败保留，当前已适配真实独立 drawer store，不改原业务动作判据。
证据：`B031-collapsed-titlebar-observation.json`, `B031-B036-expanded-layout-route-current-store.json`, `DEV11-B031-B036-real-shell-group-feed-css.json`, `result.json`, `result.json`, `result.json`

### B036 — U/I 局部复验通过；E/S 未在本组执行
原 no-directory 两禁用项（browser/terminal）且无 Task/Run；选真实登记项目 d-p-b/d-p-a 的 actual shell drawer route （PTY fixture）；右栏和全部/聚焦 Work 切换同一 drawer DOM 实例、实际群普通问答原键blocked且无Work/Task，目标原消息直接1草稿、无执行 Run。
缺项：真实终端PTY/session/PID/pwd/同根文件、真实键盘快捷键、共享写资源和并发活动Bot；没有实际原生答疑，普通群诚实受阻不计 E。
证据：`B035-B036-no-task-project-scope.json`, `B031-B036-expanded-layout-route-current-store.json`, `DEV11-B031-B036-real-shell-group-feed-css.json`, `result.json`, `result.json`

### B039 — 原业务红 U/I 复验通过；E/S/真实角色执行未覆盖
DEV10 benign bracket最小输入及实际handoff Markdown parser 原红同输入修复；实际独立 review 4次明确FAIL后 needs-you，真实fault卡一/四轮、原收据、点击第4次尝试精确交接、当前节点质量判决都正常渲染。
缺项：真实三次返工和独立原生角色/模型执行，自动停止和本人明确有界授权实链。narrow-proof 原测试的字符串 oldExactOriginalAttemptDetailStillRed 是保留旧说明，不是DEV11实际结果；后述原完整UI和parser的green才是实际复验。
证据：`B039-produced-handoff-ordinary-brackets-parser-observation.json`, `B039-execution-fault-ui-observation.json`, `B039-execution-fault-overview-dev10-narrow-proof.json`, `result.json`, `result.json`, `result.json`

### B071 — 旧 context receipt UI 红已复验通过；新 U/I 业务红：任务列表使用当前成员标签
原合同实际冻结 V1 static role、当前获准 H2、新Work显式新版；真实TDD主文件+CHECKS精确字节，不额外读未选包，必要附属缺失阻塞、恢复原digest无新attempt；当前增强测试同原binding完整五份材料读取、真实逐件digest、两方法主/附属，本轮复用5件各0字节、带原全文receipt和before-effect计数、真实SQLite读取事件/精确scope及UI展开展示；详情原冻结实例revision/model目标标记正确，真实原任务列表仍显示刚编辑的新当前成员名称。
缺项：三个实际驱动/profile/model/effort、自然自主压缩静态保续、真实 ACL、重开恢复、原native身份作用；结构第四适配器提供假native资格/authorize，生产真实runtime.capability仍NULL。不能算E/S。需修复 TaskPane 列表旧Work成员来源。
证据：`B071-B080-actual-managed-context-receipt-ui-observation.json`, `B060-B061-B071-B072-B080-exact-context-package.json`, `B071-B074-frozen-role-current-h2.json`, `DEV11-B071-B080-exact-frozen-method-read-and-reuse-ui.json`, `result.json`, `result.json`, `result.json`, `result.json`

### B080 — 旧 unknown/非零 与 context receipt UI 红复验通过；新业务红 ①冻结任务列表标签 ②实际截断原件错误标完整且原键无法校验恢复
原物理业务fixture command exit1 vs助手文本/质量NOT_EXECUTED，原 unknown UI明确、未消费；同源材料取得/同哈希原全文复用记录如 B071（7个生产 managed-context 单测含 partial拒绝、全文证据失效、重新读取、退出/失证）。实际 AgentStore无artifact存1,100,052字节合成文本降为131,072字符且storedTruncated=true：M14ResultAuthority只检truncated而将实际截断误 complete=true；UI显示已登记完整原件，实际同原item/原request恢复全文文件后已错误complete的结果不复核，direct fullOutput digest不同、verifyRetained false（原始未消费仍明确）。独立真实本地artifact完整原件 proof+UI绿，默认M14 authority消费拒绝；正向已消费UI分账仅由显式测试adoption authority驱动。
缺项：真实执行/实际 native工具、权限硬ACL、真实模型档位/压缩/预算计量/并发工作和真实业务消费收据仍未证明；不能把 synthetic adoption authority 正例冒充生产消费；先修 storedTruncated 正反原件和冻结任务来源。
证据：`B080-original-nonzero-unknown-ui-observation.json`, `DEV11-B071-B080-exact-frozen-method-read-and-reuse-ui.json`, `DEV11-B080-actual-truncated-original-result-observation.json`, `DEV11-B080-original-M14-complete-result-consumer-ui.json`, `result.json`, `result.json`, `result.json`

### B058, B073 — 原业务红 U/I 复验通过；E/S 未执行
新Feature省整个QA test-case design/product coverage 直接 rejected (required-coverage-input)；作者代做及先后顺序不合法拒绝；官种完整用例设计→独立coverage→相应实际QA收据链、精确当前输入/输出版本和必要质量门，旧测试、附加门与整链均绿。
缺项：真实模型生成用例、真实独立研发/QA实际执行及原native证据，跨 Work 复用仍需精确已审且适用证据。
证据：`B058-B073-omitted-qa-cases-plan-observation.json`, `B058-B073-additional-coverage-order-independent-author-dev10.json`, `B057-B058-B069-B073-B075-official-valid-and-negative-plan.json`, `B057-B058-B069-B073-official-exact-quality-chain.json`, `result.json`, `result.json`, `result.json`

### B069 — 原业务红 U/I 复验通过；E/S 未执行
设计目标 FAIL、原独立report节点完成但不可等价目标PASS，实际 reserve downstream 拒绝；正例官种设计+独立review、材料用例/coverage及实现双维FAIL后V2，新独立review+QA真实数据链，普通Bug OFF/ON/strict同组回归均绿。
缺项：真正业务角色与真实研发/独立测试/自动调度，系统相关层。
证据：`B069-design-fail-downstream-observation.json`, `B057-B058-B069-B073-official-exact-quality-chain.json`, `B076-B078-off-real-applicability-actual-gates.json`, `B077-frozen-on-current-bug-review.json`, `B078-strict-two-independent-reviewers.json`, `result.json`

### B033, B035 — 原 UI 同组附带回归，不新增全例
确认稿本地文件/合法原型文档链接入口及无任务不得造Task/Run（原 renderer 2 断言通过）。物理FileService/浏览器owner另见DEV10相同旧证据，不是本轮实际文件/页面操作。
缺项：真实App精确文件树/路由、真实 browsing owner URL/title/DOM；无合法任务的草案网页原生 owner 模式未核。
证据：`B033-confirmation-link-ui-observation.json`, `B035-draft-local-prototype-link-ui-observation.json`, `result.json`

### Broker 防御性合约 — 独立 U/I 通过，不计正式ID
真实 BotHostTools managed catalog 17 名＋原普通已注册8名==exact host allowlist 25；实际 PrivateApplicationBroker.receive 未绑定本地合成 peer 25 全部 AUTH_REQUIRED（说明解析认可但不授权）、5任意未注册字符串 INVALID_INPUT，实际 denial ledger 30、0工具调用；四新名字含pending/approve/delivery/reuse_input实际host未有活动原native均拒绝、非管理旁路拒绝。
缺项：无克隆token/实际private socket/native process，未建立真实认证链，未测试真实账号或外部应用成功调用；不能将解析通过当权限/实际工具通过。
证据：`DEV11-broker-managed-allowlist-actual-parser.json`, `result.json`

## 两项实际新红（原样保留）
- B071, B080：已选旧Work任务列表 MemberName 使用当前 team，显示新成员配置名称；详情实际冻结信息正确。；src/renderer/features/bots/work-group.tsx TaskPane RowLink -> MemberName
- B080：AgentStore storedTruncated 原标记未由 M14ResultAuthority 消费；131072字符截断被错误 fullOutput.complete:true，BotResultService.observe原key补实际1.1MB全文后仍返错误complete收据；direct新摘要不同且verifyRetained false。；src/main/core/agent/agent-store.ts itemJson; src/main/core/bots/m14-result-authority.ts actual; result-service.ts observe

## 分项实际进程结果
| 组 | tests | pass | fail | skip | exit |
|---|---:|---:|---:|---:|---:|
| broker-allowlist | 1 | 1 | 0 | 0 | 0 |
| context-original | 2 | 2 | 0 | 0 | 0 |
| context-receipt-ui | 1 | 1 | 0 | 0 | 0 |
| context-reuse-and-results-ui | 3 | 1 | 2 | 0 | 1 |
| evidence-ui | 1 | 1 | 0 | 0 | 0 |
| fault-overview | 1 | 1 | 0 | 0 | 0 |
| layout-css-and-group | 1 | 1 | 0 | 0 | 0 |
| layout-exact-collapsed-nodir | 2 | 2 | 0 | 0 | 0 |
| layout-store-adapter | 1 | 1 | 0 | 0 | 0 |
| managed-context-unit | 7 | 7 | 0 | 0 | 0 |
| markdown-repro | 1 | 1 | 0 | 0 | 0 |
| new-gates | 1 | 1 | 0 | 0 | 0 |
| original-plans | 4 | 4 | 0 | 0 | 0 |
| original-quality | 5 | 5 | 0 | 0 | 0 |
| original-ui | 3 | 3 | 0 | 0 | 0 |
| roles-original | 1 | 1 | 0 | 0 | 0 |

B039原崩溃、B071/B080旧界面原红、B058/B069/B073前轮红均保存于旧独立目录；未改原红。新红无fixture失败。`DEV11-B-replay-coverage.json`含每组实际命令、执行源码与原证据hash、实测边界；测试仅在本次私有源，原生/账户/外部网络/日常App没有调用。16组均完成wait、无timeout，私有TMP fixture目录空，测试运行资源已释放。
