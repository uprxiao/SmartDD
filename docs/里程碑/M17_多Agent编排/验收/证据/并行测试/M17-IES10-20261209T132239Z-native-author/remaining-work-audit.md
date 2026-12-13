# M17 部分用例 · 原合同与现有证据筛查

核对 feature/0.1.8 权威执行账中 65 个「部分」及 A2.0 当前原文。对照已归档报告中正向「整条通过／全部层级」表述，落到现行部分 ID 的内容均有限定范围或明确保留未验项。当前没有发现满足全部原层级却漏计的案例，也没有找到可在不具备真实专业前置时一次补全整条的案例。报告列出现有 App 可独立执行的缺项，不更改原状态。

## A107 的原 5 步

原用例 `验收/测试用例.md:207`，F13 `:25`，执行账 `验收/执行与缺陷记录.md:589`。

| 原步骤 | 当前真实证据 | 准确剩余 |
| --- | --- | --- |
| 1 固定正式协调器、解析器和验证器的输入、输出、字段与失败分支 | DEV103 的原非字符串 command 被误识别红、同输入复验、真实 TimelineProjector/M14/SQLite I；IES08 的 digest、错层级、失败值固定协议；IES09 的正式软件受理和官方 Node 固定配方 | 原接线在当前获准的实际原生作者及独立 QA 正式受理前同时成立。现有软件角色由内存受控源提供。 |
| 2 固定两端环境、工具、可复验路径、被验对象及权限 | IES08/09 的精确官方 Node、Git SHA、受控认证双角色、应用启动与资源摘要 | 缺正式当前作者实际写域、原 Task/Run/turn/binding 与独立 QA 对当前候选之实际环境/可信权限绑定。 |
| 3 真实正常正控和缺依赖负控 | IES08 在实际运行器中去除必需系统动态库，真实加载失败；恢复同 Git 通过多字节与转义，exit 0 无输出判 FAIL，截断 UNKNOWN；硬只读和 scratch 实际可写 | 本机验证器层已具备独立正负。不能外推为当前原生作者环境。 |
| 4 同原材料修正解析、夹具并复验 | DEV103 原字段无可信类型误判的修正；IES08 原 Zod 夹具断言修正后同输入复验；实际环境依赖恢复 | 已有本地原件。 |
| 5 原红、原始输出、实际退出与清场 | DEV103 独立原红及真实本机 U/I；IES08 原 raw loader/命令/退出与 Git 清场；IES09 原受理、回滚、缺用例块和缓存/候选连续性 | 已有本地原件，正式两角色的实际运行/关闭随步骤 1、2 补。 |

这里的缺口已形成具体生产调用路径。 `src/main/index.ts:324–326` 组合 NativeDocumentWork 与软件配方受理。 `src/main/core/bots/native-qualification.ts:148–172` 只有在现行 qualified native 存在、已核计划且 authorization 和 enforced-access 没有硬失败时才冻结软件配方、在原事务封存并登记。 `src/main/core/bots/native-document-work.ts:89` 当前明确拒绝 implementation、integration 及超出文档/冻结读取路径。IES09 的真 Node/SQLite/隔离运行抵达生产服务入口，调用方原生软件能力仍受控；无运行器复测可以代替该接线。保留原固定验证器协议，无需增强或重复模型无关测试。

可复核入口（相对 M17 验收证据目录）

- `M17-M18_DEV103_20261209/README.md`，`G5-observation/original-red/evidence/independent-first-summary.json`，`G5-observation/v2-green/evidence/{actual-U.json,actual-I.json,independent-closed-summary.json}`
- `并行测试/M17-IES08-20261209T125754Z-runtime/A107/{production-preflight.json,system-loader-observation.json,system-validator.json,independent-system-audit.json}`
- `并行测试/M17-IES09-20261209T130905Z-software-admission/A041/{shared-late-live-software-role-gates.json,shared-qualification-transaction-rollback.json,late-missing-block-actual.json}`，同批 README 明确仍无真实软件作者权限。

## 不依赖供应商的实包原步候选

1. **A006 步骤 2、3 及 4 的确认部分。** 原基线 `验收/测试用例.md:40`，原 DEV08 报告 `证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.md:21–28`，现账 `验收/执行与缺陷记录.md:488`，DEV12 局部原生产群补充路径 `证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.md:45–49`。复用 DEV08 原 WorkService/Plan/M14 真实本机夹具模式造 W1 已接受 R1 附件 V1 与 W2 独立真实记录，先保证零活动原生及已安全终态，再用最新包真实点「提出范围变更」→修改正文/AC→提交。核 W1 单独暂停、原 R1/附件/Run 不变、W2 不动，随后点实际「确认新需求版本」，核同原 Work/Run 到 R2 新确认、保留旧历史和无偷偷新派发。控件位于 `src/renderer/features/bots/work-group.tsx:45–74,91,112–118`。本机实际可确认到 W1 awaiting-continue；原步骤 1 的已接受 Work 普通补充实际送到当前负责人、原步骤 4 的真实负责人提交新计划及同原作者返工/复验还需要真正的当前 F1 运行，不能直接补库或 RPC 冒实际后继。
2. **A028 步骤 3、4 的实际界面受阻和补证决策。** 原 `验收/测试用例.md:77`。真 Git 错 SHA/脏 checkout/异 worktree/事务漂移已有 `证据/并行测试/M17-IS02-20261209T103025Z-verification/A028-Git成果提交/` 的 2/2 本机 I；真 Host/M14 受控非 Git 文档见 `证据/M17-M18_DEV100_20261209/A028-controlled-I/candidate-e2-green/driver/fixture.test.ts:477–565`。可把独立新试验停在原结果全文已消费、原 Attempt 已结算无结构化产物、尚未批准补证这一真实服务中间点。私有实包读「原任务已安全终态，但缺结构化成果」与 Gate BLOCKED，首点「授权一次原任务补证」后真实输入原因并确认。仅产一个精准批准决定，其余产物/Git/QA/派发和 Task 计数不增，正常重开原决定；UI `src/renderer/features/bots/work-group.tsx:584–596`。先核当前宿主是否有真实可续资格通过负向，现行 `work-control.ts:75–90` 需要 current runtime proof，禁止为点击通过加权。若不可核就保留界面/拒绝路径。原软件作者实际原生尾文本、同原任务当前 Git 补证才是完整通过。
3. **备选 A085 先保留，不重复已覆盖动作。** DEV41 真原生同 author/reviewer 的 V1 到 V2 和实际读取，见 `证据/M17-M18_DEV41_20261208/README.md:10–11`；固定入口与同 binding 的验证 `证据/并行测试/M17-IES04-20261209T115559Z-stale-dependency/A085/evidence/fixed-entry-receipts.json` 只有受控 native；实际 UI 原两个版本已由 `证据/并行测试/M17-IES03-20261209T110843Z-continue/A085/实包历史/README.md` 覆盖。原步骤 5 需要这条真实同 binding 动作的实际物理 ACL 和当前冻结读取回执组合，不能用两组不同身份的证据拼成整条。

另外核对 A043（原独立审和真实集成 28AC 尚缺）、A034（四轮真实独立原收据的负责人汇报与 W2 真正推进未有）、A097（未覆盖两个真实负责人自然提交及新版实际派发）、A010（缺双真实原生在运行）及 A065（同一真实正式 Work/Attempt 的实际来源与业务页核对）。各自已有工具、历史或受控夹具，但无法一次补完全部原层级。此次只读公共目录，未启动 App、访问 provider 或执行模型，未改公共工作区或账。
