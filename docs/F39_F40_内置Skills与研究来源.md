# F39／F40 内置专业 Skills 与参考项目（前期调研索引）

2026-12-02。关联：[F39 多 Agent 编排](F39_多Agent编排.md)、[F40 Bots](F40_Bots数字员工.md)。记录本轮已调研的来源和候选能力，不代表已经内置、安装、复制或验收。详细能力合同、合法复用、版本及测试在正式阶段技研确定。

## 1. 官方 Skills 的产品方向

WillYou 内置经筛选、适配、测试的专业能力库，按照工作职责组织（而非把第三方项目所有命令原样复制）。Skill 指导专业工作；宿主管理运行状态、任务、依赖、权限和关卡；Workflow 组合 Skill 与 Role；Bot 复用 Workflow 及直接能力。

| 能力／阶段 | 候选 Skills（源名，非最终 WillYou 命名） | 来源 |
| --- | --- | --- |
| 需求访谈 | `grill-me`、`grilling`、`grill-with-docs`、`wayfinder`、`to-questionnaire` | Matt Pocock |
| 领域建模 | `domain-modeling`（Glossary、ADR） | Matt Pocock |
| 调研 | `research`、`how`、`why`、`figure-it-out` | Matt Pocock、PStack |
| 架构／设计 | `codebase-design`、`prototype`、`improve-codebase-architecture`、`architect` | Matt Pocock、PStack |
| 规格／任务规划 | `to-spec`、`to-tickets`、`triage`；`spec-writer`、`issue-writer`、`spec-format` | Matt Pocock、Damian、Orca |
| 研发 | `implement`、`tdd`；`implement-spec`、`swarm`、`poteto-mode` 的执行思想 | Matt Pocock、PStack |
| 普通功能缺陷处理 | `diagnosing-bugs`、`principle-fix-root-causes`、`bug-reproduction`、`ci-failure-triage`、`issue-triage` | Matt Pocock、PStack、Orca |
| 测试／验证 | `create-verification-skill`、`maintain-verification-skill`、`principle-prove-it-works`、`principle-test-behavior-not-implementation`、`statechart`；条件适用时 `create-formal-verification-skill`、`maintain-formal-verification-skill` | PStack |
| 质量评审 | `code-review`、`interrogate`、`reflect`、`blast-radius`、`team-code-review`、`pr-review-checklist` | Matt Pocock、PStack、Damian、Orca |
| 工程就绪度 | `code-base-readiness`（文章中也写作 codebase-readiness）、`agent-ready` | Damian |
| 交付 | `pr`、`stacked-prs`、`conventional-commits`、`conventional-comments`、`release-readiness`、`release-notes-style` | Matt Pocock、Damian、Orca |
| 复盘 | `retro`、`principle-encode-lessons-in-structure`、`principle-model-the-domain`、`principle-boundary-discipline`、`principle-type-system-discipline` | Matt Pocock、PStack |
| 上下文与人工步骤 | `handoff`、`writing-for-agents`、`wizard`、`recall`、`ketchup`、`show-me-your-work` | Matt Pocock、PStack |
| Bot 与编排的宿主操作 | `orchestration`、`orca-cli`、Bot 模板能力；WillYou 对应的委派、任务图、工作流及应用操作规范 | Orca 参考、WillYou 自研 |

重叠能力（例如两个 tdd、两个规格生成 Skill、多个编排入口）先明确各自职责，再选择／融合；避免同一运行中多个工作流路由器争夺调度权。角色和工作流可分别声明实际用到的 Skill。原项目中明确属用户显式调用的能力（如 Matt 的 `to-spec`、`to-tickets`）需保留相应调用意图或明确的宿主授权机制，不直接绕过。

## 2. 现有本地／WillYou 自研 Skills 候选

运行时需核实实际 discovery、版本、已加载与可调用，以下是讨论中已识别的 Skill 名称，并非产品已内置的声明。

| Skill | 候选用途 |
| --- | --- |
| `requirement-to-prd` | 需求规格／PRD |
| `ultra-backend-summary-design` | 后端概要设计 |
| `design-doc-writer-reviewer` | 设计文档编写和核查 |
| `ais-backend-java-rules` | AIS Java 项目研发规范 |
| `ui-product-handoff`、`prototype-business-consistency-reviewer` | 原型与产品需求交接和一致性 |
| `codex-reviewer` | 文档／代码质量评审 |
| `source-driven-ui-test` | 基于源码的普通业务 UI 测试 |
| `willyou-browser-browser`、`willyou-browser-reproduce-bug` | 已授权环境的浏览器操作、普通功能缺陷复验 |
| `export-zentao-bugs`、`resolve-zentao-bug-round` | 禅道读取与普通功能缺陷处理流程参考；外部流转须以现有应用契约和授权为准 |
| `willyou-project-db-diagnostics` | 项目数据库受控只读诊断能力参考 |
| `understand-anything:understand` | 代码库结构与项目知识理解 |
| `pstack:*` | 已存在的 PStack 本地安装，用于参考及评估具体能力 |

平台调用类 Skills 只封装 WillYou 实际支持的工具接口、版本和授权，不虚构操作能力。专业工程 Skills 与应用连接器分离。禅道写操作、外部触发等不因参考 Skill 存在就视为产品可用。

## 3. 参考项目与证据边界

| 项目 | 本地／来源 | 值得借鉴 |
| --- | --- | --- |
| [Matt Pocock Skills](https://github.com/mattpocock/skills) | 已拉取 `/Users/liubu/hx/3.GitHubProject/mattpocock-skills`，Commit `fe3b143`，MIT；源码已读 | 工程主流程、Grilling 决策树、领域词汇和 ADR、纵向切片、双轴独立评审、Retro、实验性 software-factory／chief-of-staff |
| [PStack](https://github.com/backnotprop/pstack) | 本地安装镜像 `~/.codex/skills/pstack-backnotprop`；抽查实际 Skill 文件；前期仅安装镜像；后续第十一、十四轮已取得 exact public 源字节（见下） | 多任务类型 Playbook、角色模型配置、验证与证据、交叉评审、工程原则 |
| [Orca](https://github.com/stablyai/orca) | 本地 `/Users/liubu/hx/3.GitHubProject/orca`，Commit `1a23c997a27`；源码已读 | Bot Home、身份／记忆、模板包、Skill 作用域、Task DAG、Decision Gate、Worker 及消息；业务图生成与执行拆开 |
| [Damian agent-skills](https://github.com/dgalarza/agent-skills) | 文章调研，当前未拉取核验 | 代码库就绪度、规格／工单、六维评审、堆叠 PR、提交规范 |
| [GitHub Spec Kit](https://github.com/github/spec-kit) | 文章调研，尚未拉取核验 | spec／plan／tasks 结构及明确可复用的工程产物 |
| [Shipit](https://github.com/carlzxc71/shipit) | 文章调研，尚未拉取核验 | Grilling＋Spec Kit 串联、自动循环、评审返工、上限与停止条件 |
| [Herdr](https://herdr.dev)、[Pi](https://pi.dev) | 文章调研 | 多 Agent 跨执行器工作空间、终端及本地模型协调思路；WillYou 已有相当部分执行底座，无需首期替换 |
| [Railbed](https://github.com/PraxisForward/Railbed)、[shortlist-starter](https://github.com/ski043/shortlist-starter)、[RubyCritic](https://github.com/whitesmith/rubycritic) | 文章调研中的样例与依赖 | Agent 友好的代码库、PStack 演示、工程质量工具，非必须内置 |
| [T3 Code](https://github.com/pingdotgg/t3code) | 本地已有 `/Users/liubu/hx/3.GitHubProject/t3code`；M14 既有参考 | 当前统一 Agent 执行与任务工作区的参考，不是新增 Bots／专业流程的唯一来源 |

Matt Pocock 当前源码：`README.md`、`skills/engineering/ask-matt/SKILL.md`、`skills/productivity/grilling/SKILL.md`、`skills/engineering/{grill-with-docs,to-spec,to-tickets,implement-spec,code-review,retro}/SKILL.md`、`skills/in-progress/software-factory/SKILL.md`；40 个 Skill 文件（27 正式、9 实验、4 misc）。实验性软件工厂只是设计指南，并非可直接运行的工厂实现。

Orca 当前模板专用 Skills 13 个：`pr-review-checklist`、`bug-reproduction`、`ci-failure-triage`、`release-readiness`、`release-notes-style`、`dependency-upgrade`、`security-checklist`（限普通防御性代码审查）、`issue-triage`、`feedback-themes`、`status-brief`、`spec-format`、`incident-timeline`、`workspace-hygiene`；24 个模板涵盖编程、发布、支持、规划、运维、个人。平台级 `orchestration`、`orca-cli`、Linear／Jira、插件作者等 Skills 用于平台操作。参考文件 `src/shared/bots/bot-templates.ts`、`src/shared/bots/bot-template-catalog/`、`src/main/bots/bot-template-skills/`、`skill-guides/orchestration/`、`src/main/runtime/orchestration/coordinator/coordinator.ts`；已有 Coordinator 的一个实现要求任务图预先创建，不把它误称完整自主研发流水线。

## 4. 微信文章来源（用于后续回溯）

已用公开微信文章读取工具获取正文，并在讨论中逐篇分析；没有将私人聊天或密钥放入产品文档。

| 文章 | 借鉴重点 |
| --- | --- |
| [从 /grill-me 到 PStack，他构建了自己的 AI 循环工作流](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485254&idx=1&sn=200383f3d5397dd1a2d8a5cc9e1b7296) | Shape／Build／Review／Ship；工具和角色解耦 |
| [从 /grill-me 到 PStack 工作流实战，一个真实的 CRM 功能](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485269&idx=1&sn=f26bd45abd0147c206dc3c1f2afbd83c) | 规格、工单、并行、就绪度与生产质量关卡 |
| [P-Stack 不是技能库：把 AI Agent 变成工程团队](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485276&idx=1&sn=7ef277761fe5291f5b6143fe16c31bb8) | Playbook、角色配置、验证证据 |
| [从 grill-me 到 spec-kit，他不再微观管理 AI Agent](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485325&idx=1&sn=e72ada96efac6cee6507aca78658b313) | 需求对齐与验收由人主导，中间自治、循环上限 |
| [所有代码都是烂的（除了我的），Poteto 的倒金字塔架构](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485332&idx=1&sn=38fe28aa61a53f70659f4977e7c64c17) | 优先架构、静态验证、运行验证，再提示与人工检查 |
| [Matt Pocock 最新 69 分钟实战，如何用 skills 交付 21,000 行代码](https://mp.weixin.qq.com/s?__biz=Mzg5MTIwMjA0NQ==&mid=2247485352&idx=1&sn=5d8245cf33f5f4bef5cb2dd613f6a28a) | 领域词汇、ADR、原型、规格、任务切分、独立评审、复盘 |

## 5. 正式研发前的内置能力核验

- 逐项确定来源、版本／提交、许可证及 NOTICE 义务，识别 Skill 的依赖工具、模型／宿主特有调用方式及可授权的使用环境；仅研究不等于可直接复制发布。
- 确认 WillYou 现有 Registry／Projection 的使用路径，设计官方、全局、项目、Bot、Role、Step 的优先级及冲突策略；模板／工作流运行冻结实际 Skill 版本和必要依赖。
- 对源文件、识别、实际 loaded-session 与真实能力执行做对应核验，不能只凭 Skill 出现在菜单即认定可运行；保留配置回执及失败原因。
- 区分路由入口与具体专业单元。对用到的命令、输入、输出、证据、权限、质量关卡、超限和恢复形成最小可审查契约；特别关注 `poteto-mode`／`implement-spec` 与 WillYou 统一调度不重复执行。
- 首期只以 M17 完整需求研发工作流做实际端到端验收；禅道普通功能 Bug 流程已后置，后续另行评审，再按真实问题补充其他模板。保持已有项目规范、权限边界和人工不可逆操作的授权。


2026-12-02 M17 第五轮已对上述本地命名候选做只读来源/许可文本/版本及实际 native Skill 研究包核对，见 [M17 第五轮专项](里程碑/M17_多Agent编排/技研/前置实验与结果_第五轮_20261202.md#3-e05e10a11a27原生-skill-冲突真实冻结完整性与候选库)。这是候选来源证据，不是批准分发、最终官方选择或实际模型执行证明。首期范围仍以 M17 R0.3 为准（禅道后置）。

2026-12-03 M17 第九轮补全九件研究候选源/完整附件、命名依赖与真实每角色 native 识别、隐式调用和 authority 证据：[详细专项](里程碑/M17_多Agent编排/技研/前置实验与结果_第九轮_20261203.md)。原包非自包含可运行，需宿主适配、最终选择和真实权限/模型验证；未批准分发或实际运行。首期 R0.3 仍以研发闭环为准，禅道后置。

2026-12-03 M17 第十一轮对上述固定候选完成两公开 exact commit 与限定50实际 blob、LICENSE 独立核验，并对一项 Matt code-review 做受限宿主适配、真实 native 显式 Skill 消费与冻结双轴评审实证。见 [第十一轮专项](里程碑/M17_多Agent编排/技研/前置实验与结果_第十一轮_20261203.md)。未证明全部官方包、实际许可能力/最终分发，不把来源通过当运行通过；首期现行 R0.4，禅道后置。

## 6. 2026-12-03 正式候选收口（D06）

用户提供的 Codex 研发过程讨论确认 Matt Pocock + PStack 为官方研发模板的专业方法来源；不新增 Superpowers，不直接运行任何原始编排 router。唯一当前阶段业务矩阵见 [M17 R0.5/R15](里程碑/M17_多Agent编排/需求.md#4-业务闭环)；[T0.18 §3.7](里程碑/M17_多Agent编排/技研/技术方案.md)、[第十四轮](里程碑/M17_多Agent编排/技研/前置实验与结果_第十四轮_20261203.md) 保留逐方法来源/适配及实际组合证据。

初审 13 核心 + 10 条件 + 5 只读参考，另核实普通返工/复盘用 principle-fix-root-causes 与 principle-encode-lessons-in-structure 两个显式、非默认条件方法。principle-sequence-verifiable-units 为复杂拆解或集成可选；arena、swarm、implement-spec、poteto-mode、grill-with-docs 仅保留工程原则参考，不进入默认运行。外部脚本/依赖未经审计或不支持执行器时保持不可用，不能因目录存在即启用。原 13+10 与新增两项运行候选、最终清单补核的 diagnosing-bugs 共 26（13 核心＋13 条件）均已有两个固定公开来源的实际包文件内容核验；diagnosing-bugs 限普通功能缺陷适配，原始 HITL shell 不执行（并非已批准发布或原包组合执行）。M18 首个研发经理 Bot 规划只复用 M17 已批准定义和本机团队，见 [M18](里程碑/M18_Bots数字员工/README.md)。
