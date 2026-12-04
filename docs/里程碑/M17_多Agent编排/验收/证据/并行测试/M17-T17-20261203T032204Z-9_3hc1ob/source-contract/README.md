# R14 — Matt Pocock + PStack 研发工作流 Skill 源码、搭配和交接合同审计

**范围：** 用户明确选定 Matt Pocock + PStack 为 WillYou 官方研发工作流的方法来源，M17 建工作流、M18 复用为 Bot；本组是研发前只读来源和适配候选契约，不将选择方向等同最终可分发的原始包。冻结 R0.4/T0.17/A0.16、R13 技研记录和来源索引，SmartDD HEAD 0fb65a2cd。R15 静态骨架、权限、独立评审及宿主关卡不变；仅在隔离目录生成 metadata/合同/证据。不执行第三方 Skill、脚本、外部插件、网络请求或模型，不修改安装、真实项目、源码或用户配置。真实 Skill 消费与业务闭环由其他专项独立取证，本组不计入正式验收通过数。

## 1. 实际源与完整包

| 证据 | Matt Pocock | PStack |
|---|---|---|
| 源 | `~/hx/3.GitHubProject/mattpocock-skills` | `~/.codex/skills/pstack-backnotprop` |
| 固定提交 | 本地真实 Git HEAD fe3b143d813e0d9f0b22531e4e4c5f239745d643，clean；12 个包每个真实文件集/mode/Git blob 与该提交逐项相符 | 本地安装 metadata pin 25abb38559ddbabec563646224d09eff9a250eca，declared upstream version 0.15.36；镜像无本地 .git，当前包只可证实际内容与已知 metadata 声明 |
| 本轮范围 | 核心8、条件2、参考2 | 核心5、条件8、参考3 |
| 独立 public 证据复用 | R11 真实公共 exact commit 有限 43 blob；本轮采用范围中 10 个完整包逐文件再次命中 R11 内容/路径/mode/包树（全部 8 核心，加 retro、grill-with-docs） | R11 真实公共 exact commit 有限 7 blob；本轮 2 个完整包命中（create-verification-skill、maintain-verification-skill） |
| 许可 | 根 MIT LICENSE 当前 SHA 与 R11 实际公开 bytes 相同 | 根 MIT LICENSE 当前 SHA 与 R11 实际公开 bytes 相同 |

**28/28 包实际存在，514 正规文件 / 3,322,252 bytes，所有文件 SHA256、Git canonical blob SHA1、可执行位、包树摘要及完整 frontmatter**。不复制全量第三方主体文本。附属文件未遗漏：domain-modeling 的 ADR/GLOSSARY 两格式，tdd 的 tests/mocking，architect 三参考、create-verification-skill 三 feature-map 样例，prototype 两分支引用，statechart 407（脚本、测试、TLA corpus、参考），poteto-mode 43（router/playbook/script 等）。全部包及祖先名称扫描只见相应根/LICENSE；许可文字必须保留版权与许可声明，不能据此推断所有外部依赖及最终分发法律合规。

R11 独立公共读取并非覆盖 R14 全部扩展范围：本轮 **12/28 完整包、29 文件** 与之前真实获取公开 blob 的 bytes、Git OID、mode/fileSet 完全对应，核心 **9/13**（Matt 8/8，PStack create-verification-skill）。新增 4 个 PStack 核心 architect、principle-prove-it-works、principle-test-behavior-not-implementation、principle-boundary-discipline 目前只有本地固定镜像证据，未对其新做独立 public blob 比对。新扩展候选多数也如此；Matt 另两个包本地 Git exact commit 可证但没有 R11 限定公共 bytes 比对。最终派生包发布前需补足纳入内容的真实公共来源/依赖、NOTICE、适配及运行回执。**不将 R11 既有 public commit 对应偷换为全部文件均比较。** 两历史证据 manifest 和冻结输入 SHA 已复验。

22 个包声明显式调用（核心 8）——前置 YAML `disable-model-invocation: true` 或 agents/openai.yaml `allow_implicit_invocation: false`；其余没有这些标记也不扩大权限。宿主应保存具体 Skill id/version/tree-digest 和此次工作流显式调用意图，不能因加载列表可见就视为执行授权。inventory 中的 4 个未解析 Markdown link 是源样例占位（domain-modeling/GLOSSARY-FORMAT.md 44–46 样例项目目录，why/references/synthesizer-prompt.md:65 示例 url）；不伪称实际附件缺失。实际 authored Markdown 相对链接 occurrence 为静态扫描，原生脚本代码的运行时引入和动态路径不作完全性证明。

## 2. 13 个核心的搭配与真实来源约束

以下是可验收的适配方向而非裸包运行。主项负责该步骤专业产物，原则项只约束行为，不作为额外可自动调度 Agent；宿主拥有 DAG、权限、资源和产物版本。

| 核心源名 | 保留的源原则（实际 SKILL.md 行号） | WillYou 接法 |
|---|---|---|
| Matt grilling | 6–30：依赖决策树、可提问 frontier、带建议、事实由 agent 查，真正决定由人 | 需求澄清主项；实际未决决策回执，自动查事实走宿主，不递归 spawn |
| Matt domain-modeling | 46–74：精确术语、边界案例、实际代码矛盾、ADR 三条件 | 澄清/架构；版本化 glossary＋ADR 候选，确认后写指定项目；不能把术语文件当规范 |
| Matt research | 6–12：一次研究由主要来源支持每项主张 | 调研主项；输出 claim→source/ref/version→实证/未知，宿主分派 |
| Matt to-spec | 4,7–19,23–69：显式合成已有决策、确认最高 public test seams、故事及规格范畴 | 规格主项；只用冻结决策、设计/评审，生成 Spec；原 tracker/setup/label 删除 |
| Matt to-tickets | 27–67：纵向可独立验证 slice、blocking edge、批准拆分，wide refactor expand–contract 例外 | 拆解主项；受控 TicketPlan、真实清单批准与第二次预检；宿主独占 frontier，禁止写 issue tracker |
| Matt implement | 4,7–17：指定 ticket、TDD、实际 typecheck / tests、commit，再 code-review | 研发主项；只在私有工作树按批准 scope 做事、真实输出/提交凭据；原 native 自行 commit 与同 worker 内部自评调度不能取代宿主收尾与独立 review |
| Matt tdd | 14–38：指定 public seams，独立预期、red first、每次一个最小 slice；26 额外引用 codebase-design | 研发辅项；与 PStack behavior principle 同步；预先批准 seams；未入选 codebase-design 不自动跑，可从固定来源作适配词汇引用 |
| Matt code-review | 8–11,21–32,36–41,58–89：固定 diff、双轴、fresh context、项目标准覆盖通用启发式、缺 spec 明确 skip | 独立评审主项：宿主分两个独立槽位或按冻结定义约束；测试与评审同集成版本；缺 spec/硬约束时不能通过。设计评审是面向设计产物的单独适配，不假称存在代码 diff |
| PStack architect | 23–47,53–79：先理解现状，两结构候选、caller-first sketch、rationale/red flags、出现系统性偏差重设计 | 架构主项；只输出 sketch/rationale，禁原生固定模型/arena fallback、默认跳 checkpoint 自动进代码；真实设计 review 保留 |
| PStack principle-prove-it-works | 9–22：真实 artifact、独立可重跑脚本、证据持久 | 研发/测试/宿主证据规则；不能将主张、编译或截图代替真实证据 |
| PStack principle-test-behavior-not-implementation | 9–20：应当发现行为变化而不受内部重构影响 | 辅验收/测试原则；独立 oracle、实际目标界面/契约、正负对照 |
| PStack principle-boundary-discipline | 14–30：边界验证、领域类型、薄 adapter | 设计/实现辅原则；宿主/第三方/持久化 reopen 都是边界，不能把“信任内部”当省略认证或持久化核验 |
| PStack create-verification-skill | 9–40：复用真实归属 harness、隔离、launch/doctor/drive/evidence/cleanup/helpers、feature map，先真执行一次 | 验证准备主项；只生成经过宿主审查的 run-scope 草案/项目候选，明确分离生成、驱动、实际 proof；不自动安装/修复全局环境 |

核心中有重复互补：TDD 负责研发 red→green 的工作方法；behavior-not-implementation 负责观察面与断言设计；prove-it-works 负责实际证据质量；create-verification-skill 只负责验证工具链与用户旅程，不是自动授予测试通过。Review 判断规范/需求两个轴，与测试结果相互补充而不能替代。

## 3. 10 个条件增强与 5 个只读思想参考

条件项不并入每个运行，不自动添加 DAG 或改变业务范围；经冻结定义要求或真正条件触发时才能由宿主安排。参考项不是可选节点 Skills 的可执行项。

| 源名 | 使用条件、产物及不直接运行原因 |
|---|---|
| Matt prototype | 设计问题尚需可观察答案 → 试验性逻辑/界面、状态展示、结论和证据链接；源 14–26 原建议 scratch/commit/issue pointer，改私有候选；不当生产 UI 验收 |
| Matt retro | 交付复盘必要，详细方法可条件启用 → 实际本次证据、自动确定性 guard vs judgment rule、建议排序；源 11–25 的 writing-for-agents 与任意 session log 搜寻限宿主本次运行；不自动改规则/Skill |
| PStack interrogate | 争议设计/行为 → 精确受控普通功能探针和证据、已确认问题及排除；源 17–25 arena/独立复核由宿主安排，review 不修复 |
| PStack blast-radius | 高影响范围/迁移 → 安全不变量、影响路径、风险与验证深度；源 17–46 不能只列 caller，保留未证；原 why/arena/unslop 及外部 PR 不自动运行 |
| PStack statechart | 复杂状态规则 → 独立的 TLA+ 模型、规则/反例图；源 13–21 实际脚本首次联网安装 TLC/Java/mise，当前 toolchain 尚未审计，**不可直接执行/内置运行**。形式模型不是现有真实 App 证据 |
| PStack figure-it-out | 大量复杂未知 → 验证目标、计划/小单元候选、unknown 记录；源 13–50 自设计执行循环/多 playbook 路由不得接管冻结 R15，只可输出候选建议 |
| PStack how | 现状架构难懂 → 实际调用链及引用；源 11、22、24–36 使用固定外部模型及 spawn，由宿主只读角色代替 |
| PStack why | 必需设计理由 → 事实与置信/来源；源 13、27–79 包含广泛外部 MCP/PR/监控/聊天等访问，先限于本项目已批准资料，其余标 missing，禁止扩大 |
| PStack maintain-verification-skill | 后续验证资产维护 → 本次每 feature 真实覆盖，区分 doc drift/harness gap/product regression；源 21–39 不改产品，PR/文件修改需独立修订授权 |
| PStack principle-sequence-verifiable-units | 迁移或有依赖多个单元 → 每单元前后验证、可进下一依赖；源 9–17 原 rebase/PR 思想用冻结工作树和版本收据代替，保持独立 ticket 并行 |
| Matt implement-spec | **只读参考**；源 13–42 task graph/worktree/merge/cleanup 理念保留，其原始 planner 自调度、开 PR/关闭 tracker、reset 不可直接执行 |
| Matt grill-with-docs | **只读参考**；源 7 直接调用 grilling/domain-modeling，由宿主已冻结的两个专业能力组合取代 |
| PStack poteto-mode | **只读参考**；源 20–41,94–138 是大 router，固定模型/降级、插件、脚本、动态路由/PR 等行为与 R15 冲突 |
| PStack arena | **只读参考**；源 17–44 多方案、隔离产物与交叉评审原则；模型族推断/default/fallback 和子 Agent 调度由宿主约束代替，不证明严格跨模型 |
| PStack swarm | **只读参考**；源 18–43 fanout/drain 和独立覆盖；不保留 native router、自设并发、模型 fallback |

详见 contracts.json 的逐源直接命名依赖、保留规则和替换处分，以及 291 个源行 SHA 收据。依赖项 outside-28（如 tdd 的 codebase-design、retro 的 writing-for-agents、architect 与 figure-it-out 的其他原则、show-me-your-work、unslop、cursor-team-kit）不自动扩大官方库；只适配被选必要思想，需新增运行依赖则先纳入来源、许可、版本和实际兼容性审计。文件哈希全覆盖不等于已执行完整依赖图；raw PStack 路由具有大量 transitive 动态依赖，故标参考/禁直接运行。

## 4. 14 个步骤/16 类产物和交接候选

候选 envelope 含 runId/stepId/attemptId/artifactId/kind/revision/content SHA/input refs/role/frozen SkillBinding digest，以实际宿主持久化收据为权威；文件名或 Agent 自报不是 identity。字段详细 machine-readable contracts.json；不擅自冻结生产 DDL/IPC。

| 节点 | 主产物（真正输入下一节点的内容） | 不可省略的关卡/交接 |
|---|---|---|
| 需求澄清 | DecisionTree、RequirementBaseline | 真实业务决定、范围、验收谓词及用户决策引用 |
| 调研 | ResearchReport | 确切来源、实证、未知和限制；关键未知无法支撑设计时阻塞 |
| 领域+架构 | DesignPackage | 术语、ADR、至少两个结构候选、理由、模块契约、批准测试 seam、未决风险 |
| 独立设计评审 | DesignReview | 当前需求与设计版本/slot 和独立会话；不合格回设计 |
| 规格 | Spec | 已确认设计与评审、需求映射、测试 seam、故事/排除项 |
| 任务拆解 | TicketPlan | 稳定 ticket及真实依赖、目标/验收、write scope、资源/角色 |
| 清单确认＋二次预检 | ApprovedPlanReceipt | 真正用户确认本计划 digest＋主机验证 DAG/权限/成员/资源 |
| 验证准备 | VerificationPlan | 从规格可定义测试和真实 runner / Launch-Doctor-Drive-Cleanup；可与研发并行，计划不等于测试通过 |
| Ticket 研发（一个或多个） | TicketResult | 已接受前置产物版本+本次 plan digest+真实 worktree/source/target commit、独立 red/green/typecheck receipts |
| 成果集成 | IntegrationBaseline | 宿主实际记录合入版本、所有 accepted ticket refs 及合并回执；冲突未处理阻塞 |
| 独立测试 | TestEvidence | 当前集成版本、规格、实际命令、runner receipt/raw proof、observed/expected、真实 outcome、清理 |
| 独立规范/需求双轴评审 | ReviewEvidence | 与测试同冻结提交；实际 slot/member/session/model/effort/spec/current version、分轴 findings/结论 |
| 宿主质量关卡 | GateDecision | 当前全部真实必需 Test/Review refs、阻塞、不变量；没有 Agent 或人工例外按钮 |
| 交付复盘 | Delivery、RetroProposal | 当前 commit、规格、证据索引/限制和改进候选；不合用户主线/PR/推送/发布；模板规范修改单独确认 |

设计/任务确认前的 approval 不能被模型文本代替；已批准范围内的普通实施细节不重复询问。依赖 Ticket 必须读取已接受的实际前置版本，不能仅依 completed 状态；测试失败/独立审核失败/ageing 产生精确返工及其依赖证据过期；未知准备/运行不盲重试。上述合同按冻结定义承接 R04/R05/R07/R08/R12/R14/R15/R18/R19，不更改 D04 默认资源数、预算、清理时限、最终成员策略；M18 Bot 身份/自动触发/外部平台本轮不扩展。

## 5. 已执行的验证、缺项及复验

- inventory + 291 具体 anchor 摘要 + contract static positive & 11 negative。反例分别检测：reference router 绑定、显式限制 Skill 被隐式调用、缺真实计划批准、worker 自评、Review 缺当前版本、Test 自报无 host receipt、Agent 关卡、缺独立 review、绕过 gate、DAG 环、未知输入产物。共 12/12 候选合同静态判据，两轮字节级相同。**不是实际运行宿主或业务 gate 测试。**
- 还需真实验证正式每个派生 Role/Step 包：完整冻结及实际 native consume、authority 边界、碰撞/冲突/辅助文件漂移、三个执行器适配；A11/A27 正式完整组仍未执行。设计评审无真实代码 diff 的适配要专门实测；spec seam 的实际确认，任务清单后置的批准语义要真实宿主绑定，不能以单纯模型产生 JSON 当完成。A08/A09/A14/R18 多 Ticket 实际依赖、返工导致证据过期、独立两轴拒绝/unknown/真实关卡均要求真正可复验收据。实际测试/评审输出必须分开，正式 Native/模型/权限掌控不得以此合同静态绿冒充通过。
- 入口 `./replay.sh <SmartDD root> <frozen input dir> <Matt absolute root> <PStack absolute root> <new inventory JSON>`；随后 `python3 validate-contract.py contracts.json <new inventory> <new contract result>`、`python3 verify-anchors.py contracts.json <new inventory> <Matt absolute root> <PStack absolute root> <new anchor result>`。仅只读本地和既有真实 R9/R11 元数据，Python 3 + PyYAML；不执行第三方命令，不重新发生网络或模型调用。实际两次重复见 repeatability.json。
