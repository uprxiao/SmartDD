# R9 九个研究候选 Skill 静态依赖、权限与角色边界审计

## 依据、证据级别与实际范围
- 承接 R5 的 71 条来源库存（当时找到 70 条、tdd 同名冲突）以及 pack-attempt-004 的九 Skill 字节清单，当前审计核对这两个 R5 证据的 SHA/交接回执和冻结 R0.3/T0.11/A0.10/round8。SmartDD HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7；没有改项目源或安装。
- 只读两个明确来源：Matt 本地 Git HEAD fe3b143d813e0d9f0b22531e4e4c5f239745d643 与 PStack 本地安装镜像；后者安装 metadata 声明 commit 25abb38559ddbabec563646224d09eff9a250eca、version 0.15.36，目录无 Git 元数据，因此仅证 mirror 文件/metadata 与 R5 一致，不证上游 Git 历史。未重新扫全部 71 条来源、未联网、未执行任何第三方 Skill 指令/脚本/生成器/真实模型/原生 CLI；禁止读取本机运行日志、tracker数据、日常项目权限或用户秘密。只记录元数据、哈希、引用与边界分类，不复制第三方文件正文。所有分类依据具体 path/line/source-line SHA，可复核。
- 九项全部目录 22 个常规文件：14 个 Markdown + 8 个 agents/openai.yaml，无 symlink/special。全文件集合及 SHA 与 R5 pack 完全相同。Matt 八个目录 18 文件的文件集合及每个实际文件 SHA 均匹配已固定的本地 Git blob；PStack 四文件匹配 R5 镜像清单。全包 Markdown（不是仅 SKILL.md）共 11 个相对引用：codebase-design 8、create-verification-skill 3，均指向包内实际文件/目录。该结论仅是静态路径/resource closure，**不等于完整运行依赖闭合**。另对 8 个已知名称引用的非入选包做有限元数据审计（26 文件、多个相对辅助文件、7 条进一步名称边），全部 48 文件读取前后哈希稳；非入选包不是自动候选扩容。
- 许可与 NOTICE 文本事实：两个根 LICENSE 实际 MIT 标题、permission grant、copyright notice/permission notice 条件及 warranty disclaimer 文本存在，SHA 与 R5 一致；Matt 根许可 blob 也匹配冻结 HEAD。在精确选中目录和向上祖先的 license/notice/copying/copyright 命名文件检查中仅根 LICENSE，未见独立包级 NOTICE。不可据此省略上游许可、版权声明、派生资源许可或重新分发确认；PStack 仍需上游来源与最终分发许可审核。没有作法律意见或商业许可保证。
- 六项 SKILL frontmatter 实际标记 disable-model-invocation:true：grill-with-docs、to-spec、to-tickets、implement、retro、create-verification-skill；其中前五另有 agents/openai.yaml 明确 allow_implicit_invocation:false。research / codebase-design / code-review 未声明该字段；PStack 候选没有 OpenAI YAML。字段是文本事实，不代替宿主权限/实际原生角色绑定验证。

## 九项审计与建议（未选型、未定稿）
| 候选 | 实际依赖/作用与人工边界 | 建议、产物与角色 |
|---|---|---|
| Matt / grill-with-docs | SKILL 主体（第7行）仅要求调用 grilling 和 domain-modeling；两者存在实际本地源但不在九项。前者需要真人多轮决策/最终确认及 fresh-context 子Agent，后者修改术语/ADR；同包路径闭合不能解决跨 Skill 缺失。 | **不能作为九项自包含原包直接运行**。把访谈置于宿主需求澄清/待人节点；经本人确认的术语/决策草稿合并唯一需求/技研，不让子Agent批准自己，不默认再调两未选Skill。 |
| Matt / research | 后台 fresh-context Agent、第一方来源、研究 Markdown 输出（第6–12行）；项目/在线/API来源动态，未指定必用具体外部服务。 | **需宿主适配**。研究角色只读明确授权资料，宿主安排 Worker/预算/并发；结论与未知带引用，输出指定本地研究文件。联网/登录/授权不是选择Skill自动获得。 |
| Matt / codebase-design | 两份包内深模块设计/依赖分类资源闭合。备选分支要求 3+ 并行 Agent（DESIGN-IT-TWICE.md 第21行），读项目 GLOSSARY，第30行；Deepening 第34行提出替代后删旧浅层测试。PGLite/Stripe/Twilio、payment 示意代码是讲解示例（DEEPENING.md 15/25行、SKILL.md 74–93行），不是本包实际运行依赖。 | **核心参考可复用**，架构/研发/评审共享语义；扩展子Agent设计必须限宿主人数/预算，删测试/重构必须依已批准范围/覆盖。不能以词汇覆盖真实项目规范。 |
| Matt / to-spec | 依赖项目 tracker/标签配置，若缺提示未选 setup；读取 repo 术语与ADR；需真人核实测试界面（第17行）；默认向 tracker 发布 spec 且标 ready-for-agent（第19行）。 | **非可直接运行的原包工作流步骤**。本地现有对话/已批准决策→唯一规格草稿；外部发布和正式开发批准须宿主单独真实授权，Agent规格不可冒充批准。 |
| Matt / to-tickets | 动态取 spec/issue/URL正文评论；生成显式 blocking edges；真人确认拆分后才发布（第56行）；本地 .scratch 每票文件或真实 tracker 写 issue/标签/子关系；第67行禁止改父 issue。 | **非可直接运行的原包步骤**。调度设计角色产冻结 Ticket DAG 草案，宿主校验重复/环/悬空/作用域，真实确认后独占接受；外部tracker写另授权，不把文本依赖当宿主调度证据。 |
| Matt / implement | issue 读取、裸名 tdd（第11行，Matt/PStack 均实际存在且契约不同）、动态测试、当前分支 commit（第15行）和再调 code-review、提交修复（第17行）。 | **非可直接运行的原包步骤**。严格绑定实际 Ticket/Attempt/worktree，Git共同元数据和提交证据由宿主管理；明确 tdd 来源与测试界面批准；独立评审由另角色进行，不能同 Worker 自调评审冒充独立。 |
| Matt / code-review | 两轴 fresh-context 子Agent，固定基线/commit/diff，可能读取 tracker 与实际项目规范；无固定点需问用户；缺spec跳过而非通过；保留两轴（第74–78行）。 | **需宿主适配**。可复用 Standards/Spec 双轴报告，宿主固定目标、只读权限、真实角色/模型身份。不能用并行上下文冒充跨模型，也不能直接改代码/提交；Gate由宿主凭证判定。 |
| Matt / retro | 必须调非入选 writing-for-agents（第11行）；可能搜索本机 session logs（第13行）、建议全局AGENTS、CI/check/hooks与第三方信息访问。 | **不能不受限直接安装执行**。仅可复盘明确选中的Run和最小化证据；产建议待人，不动用户全局配置/安装/账户，不默认扫描其他会话。 |
| PStack / create-verification-skill | 生成具体 project skill/feature map/helper，选择实际 build/start/driver/端口/seed/auth；可能先修不能运行的 checkout（第21行），实际执行生成验证、teardown并保留证据（第38–40行）；只证明一个 mapped feature，维护 Skill 另选。包内 Notes 控制命令及 localhost 是示例，当前包无这些二进制。 | **不能作为无约束的原包生成器直接运行**。验证工程师只在明确目标/授权/隔离构建下生成候选验证方案；宿主审阅脚本、路径、权限/身份/发现重载，真实执行与人工安全验证分别取证。生成一项证明不代表整个 M 的正式验收；维护/PR 别行授权。 |

## 直接名称边与实际资源结果
九项明确名称依赖 9 条；只有 implement→code-review 的目标正位于九项，但它仍是跨角色的运行调用，不等于宿主可接受。另 8 条是非入选/同名歧义，分为：
- 必需：grill 两条、retro 一条。grilling/domain-modeling/writing-for-agents 均是实际 Matt 本地包，不能自动装入。
- 条件：to-spec/to-tickets/code-review 对 setup 的三条配置提示；setup 确切 pinned Git 目录存在但原 71 清单未列项，此次只读核对其 7 文件及辅助模板。其内容可依用户具体配置写 repo steering/tracker 文档、git remote/标签/外部数据，不能作为自动补依赖或默认授权。
- 条件歧义：implement 的 tdd 同名在 Matt/PStack 各一个真实源；Matt 要 pre-agreed seams 并可查 codebase-design/评审，PStack 描述围绕便宜可复验 bug 的有条件采用，不可因同名自动选择或替代。
- 可选：PStack maintain-verification-skill 是后续建议（非生成器必需执行），真实本地镜像存在；其 feature 并发读取、现场驱动、可能 PR 不能自动获得授权。

引用包中 domain-modeling 的 GLOSSARY-FORMAT 有 3 个 fenced 的示例项目相对路径，不是缺失的包文件；setup 两条 GitLab CLI 外部 URI 不访问、不视为安装闭合。其他引用包的实际包内资源（ADR/GLOSSARY格式、tdd tests/mocking、writing mechanics、setup templates、triage templates）按 file manifest/prose link 元数据记录。进一步名称边包括 Matt tdd→codebase-design/code-review，setup↔triage（可选存在检查/配置），triage→grilling/domain-modeling，maintain→create；未进行无限递归或执行。

**结论：** 目前 1 项核心参考可复用（扩展流程仍需适配），2 项主要流程需宿主适配，6 项不能作为原包自包含/无约束工作流步骤直接运行。所有九项仍为研究候选，用户未选择官方包/角色。静态事实支持“原样 native 可发现”与“可授权运行/角色行为/完整依赖闭合”严格分开。需要选择最终 freeze/namespace/依赖处置、角色权限和真实用户确认合同；本组不添加新官方Skill、不把加载目录当访问排他隔离。

## 可重复性和边界
- 首次 shell 列表格式错误，未触及源。attempt-001 静态审计 0 退出，但初始 scanner 将 3 个 fenced 示例项目链接误记为缺包、把外部URI与相对闭合混在一起；真实发现和源保留。最终 scanner 明确分开，替换为精确分类并用完全合成私有对象自检 9 种链接情况（读取/存在、缺失、范围外、symlink、URI、anchor、引用式和 fenced 示例），自检后临时合成资料完整清理。第一次启动复跑的 shell 引号错误同样保留，修正不改变审计代码。
- attempt-002、003 两次最终 audit.py/role-evidence.json 同 SHA、result.json 逐字节相同 SHA 099e3e4fb86b23f3f25de0b928cdca404f2b539550b4df7ab4b173f455136206；60 项九候选具体 source-line 锚点、16 项已命名引用补充锚点，并验证 frozen docs/R5 字节关联；保持 48 文件+许可、PStack metadata 与 Matt HEAD 无变。原生/真实角色执行、外部应用/账户授权、模型消费、第三方指令可靠性、上下文泄漏与任意动态运行资源未验。
- 复跑：replay.sh <repo> <冻结输入目录>，只读 R5/R9 输入和确切来源目录，运行本审计脚本（不是第三方 Skill），创建私有输出目录并比对最终 JSON；如源改变按漂移失败而非补拉。证据：attempt-003/result.json（selected/name/classification/facts、directNamedDependencies、referenceOnlyPackages、referenceOnlyTransitiveEdges）、repeatability.json、cleanup.json、manifest.sha256.txt。无源正文副本、无模型/原生程序/外部操作/安装改动。
