# D13 独立 Skills 真实来源、Bot 配置与 Registry/Attempt 冻结技术核查

当前 SmartDD 分支 feature/0.1.8，HEAD ae18e0007ae7474ff4484d89aabf754c021f0f9c。严格在 /tmp/d13-skill-audit：未修改共享生产源码、原型、文档及暂存区；未启用第三方脚本、未访问日常项目/Registry/credential 数据、未发模型或外部请求；仅布尔检查已继承环境变量有无。本组与真实模型主链并行独立分工，结论不替代真实 AI 角色回执、正式 Bot 实现或正式产品验收。

## 1. 12 个 Bot 的真实配置清单

从现行 prototypes/m6-codex/src/project-bot-model.mjs 导出 botLibraryDefinitions() 与 botFirstTemplates()（保留 bot-definitions.json），不是按旧说明猜测。

| Bot | 所属默认团队/可选 | 原型模型配置（**演示别名**） | 挂载方法名 |
|---|---|---|---|
| 研发经理 | 研发 | Gemini/Antigravity | grilling, to-spec, to-tickets, principle-sequence-verifiable-units, retro |
| 产品经理 | 研发 | Claude Opus | grilling, domain-modeling, prototype, **technical-writing※** |
| 架构师 | 研发 | Claude Opus | research, architect, principle-boundary-discipline, blast-radius |
| 研发 DeepSeek | 研发 | DeepSeek | implement, tdd, principle-fix-root-causes |
| 研发 Codex | 研发 | GPT | implement, tdd, principle-fix-root-causes |
| 测试工程师 | 研发 | GPT | principle-test-behavior-not-implementation, principle-prove-it-works, **test-evidence※** |
| 工程规范评审 | 研发 | Claude Opus | code-review, **review-checklist※** |
| 规格评审 | 研发、扩展文档 | GPT | code-review, interrogate, principle-boundary-discipline |
| 研发 GLM | 模板库可选，非默认团队 | GLM | implement, tdd, principle-fix-root-causes |
| 文档负责人 | 扩展文档 | Gemini/Antigravity | grilling, to-spec, to-tickets, principle-sequence-verifiable-units, retro |
| 文档作者 | 扩展文档 | Claude Opus | **technical-writing※** |
| 部署工程师 | 模板库可选，非默认团队 | GPT | **project-verification※** |

※ **4 个 fixture/自定义能力占位名不是已核验 D06 官方源方法，也未发现作为本仓库正式内置包的实际文件。** 不暗改历史需求，不把类似名称自动视为同一方法。建议明确批准其最终归属：

- technical-writing：产品与文档作者所需的文字/文档领域能力，可评审来源、许可与实际独立文档交付后正式内置；当前主链若使用隔离研究适配替代，要标注。
- test-evidence：适合首要用宿主可核验的测试记录合同，不能以 Skill 文字取代真实测试；若保留为附加方法，须有受审核的本地源/版本。
- review-checklist：可作为项目规则与实际 code-review 使用的规范清单，不应凭占位名虚构另一个内置 Skill。
- project-verification：D06 official-method-reconciliation.json 明确为项目专属占位，选择实际项目验收资料/真实工具；部署仅准备和本地验证报告，实际部署发布另行授权。

统计：12 个 Bot 共使用 22 个唯一挂载名，其中 **18 个命中冻结的26 方法** + **4 个上述缺名**。剩余 8 个 D06 方法未在当前 Bot 模板挂载：create-verification-skill（核心库内按缺验收资产才选）、diagnosing-bugs、figure-it-out、how、maintain-verification-skill、principle-encode-lessons-in-structure、statechart、why。不能把旧 26 包来源核验计成现在 26 包均已跑真实模型。当前库在 fixtureSkills 另有 project-rules、integration-check 等其他合成名；也不自动等同正式生产包。

现行可配置挂载与每 attempt 实际启用必须区分：研发经理的 grilling/to-spec/to-tickets 依业务阶段，sequence/retro 按拆分或交付；产品 prototype 仅需要 UI/交互时；架构 blast-radius 仅影响域确认；研发 fix-root-causes 仅经实证普通缺陷/返工；规格 interrogate 依据具体歧义；八个未挂方法作为条件库待正式选择和批准，绝不为了凑覆盖自动装载所有。主链真实测试报告由实际模型执行者留证。

## 2. 真实 source freeze、适配和包装边界

python3 source-audit.py 退出0：逐包重核当前实际本地第三方来源与 D06 历史冻结清单。

- 当前实际 **26/26 包、470/470 常规文件**：路径、文件 SHA256、可执行位、文件集完全一致，包含根 SKILL.md 及明确列出的附属文件。25 包来自 R11/T17 核心条件公共原件相关核验，diagnosing-bugs 在补充组已核冻结原件；本次只有本地文件重新核验，没有重做任何网络来源请求。
- Matt Pocock local Git actual HEAD fe3b143d813e0d9f0b22531e4e4c5f239745d643。PStack 只读本地研究镜像，D06 pin 25abb38559ddbabec563646224d09eff9a250eca；本轮重新核的是本机当前对应的 bytes，**不宣称 PStack 有实际 Git checkout 或新网络验证**。
- source-mapping.json 按方法列实际源路径、commit/pin、历史 manifest SHA、包 file set digest、入口及全部文件 SHA，逐 Bot 关联；实际历史派生包 real-chain（grilling/domain-modeling）、real-pairs（implement/tdd、code-review/boundary-discipline、architect/prove-it-works）另对当前研究适配文件哈希核验，真实消费证据仍需查原回执；派生包非正式安装。
- 当前正式仓库 resources/standard-skills 只存在既有 project-db-diagnostics、remote-password-ssh 两包；在生产 src/scripts/build/resources 针对研发候选方法名检索未见正式内置。**D06 这 26 包是已冻结实际来源及候选派生适配，不等于当前 WillYou 产品已分发/纳管或用户日常 Runtime 已加载。** 本组不扫描日常 Registry。最终需按每个正式内置包冻结合法来源、NOTICE、适配、安全操作范围和精确包 digest，提供用户可读来源/版本，不复制 raw 包中不应执行的外部发布、任意递归调度或条件脚本。

## 3. 模型路由的已知证据与剩余覆盖

原型 ID 全部含 demo，配置只是角色选择建议，不能把默认文本标签直接作为真实 provider identity。已归档真实 M17 第13/14/16轮证据明确：

- T17/R14 Codex 实际配置 model gpt-6.1-sol 的真实多角色组合及小型普通研发接力；不能自动等同任意 GPT 演示别名。
- T17/R14 Claude Code 实际成功的是此前配置的 deepseek-flash 路由，并非验证 Claude Opus 演示别名；另需实际指定模型/可用 route 映射。
- T13/T17 AGY 实际 Gemini 4 Hydrogen 成功；Carbon 曾返回明确 quota 问题。不能静默从不可用配置切另一个模型冒称原配置通过。
- D13 仅检查继承环境变量存在性布尔（env-presence.json）作为查找线索，不证明 auth/健康/当前可执行。实际 DeepSeek/GLM 路由必须以已明确受准的 profile 与实际请求回执为依据；不能拿其他 provider 的同类名称或 env 存在冒充验证成功。本组不读取任何 key 值，不调用实际模型。
- 可选 GLM、部署 Bot 不在默认研发八人团队；需要独立最小普通实现+红绿测试（GLM）和仅本地部署准备/验收可读报告（部署，禁止实际外部发布）；扩展文档团队另跑一条实际文档目标、负责人澄清/交接、作者产生文档、规格审校和版本返工。不能用研发主链直接覆盖这三种角色。

## 4. 实际现有 M13/M14 归属/投影回归

命令 run-production.sh 以独立 HOME/TMP/WILLYOU_TEST_CACHE_DIR 调用真实现有 scripts/run-tests.mjs，运行 capability-registry / skill-projection / managed-skill-links / discovery 四 test files。**117/117 passed，exit0**，真实 SQLite migration/实际临时文件及项目/Worktree 作用域，未调用模型。

源核查：

- CapabilityRegistryService.selected(cwd) 只返回适用 scope、受纳管、启用、来源存在、无冲突的当前条目，真实 id；没有 Bot/attempt 专有 allowlist。
- SkillProjectionService.prepare 遍历 registry.selected(input.cwd)，可选 globalOnly 只针对来源 scope（不是 Bot 的 Skills 选择），配置来源多为符号链接。旧测试明确源由 V1 改 V2，投影 link 即时读到了 V2；**链接不代表 immutable frozen bytes**。源禁用/异常/同名冲突可拒绝或阻塞但启动前一轮是否实际消费须独立核验。
- skill-adapters.ts 已实现 Codex ~/.agents/skills（project root 优先，检查其他 native roots），Claude per-run plugin 或用户 skill directory，AGY per-run private-directory；需在现有能力上补 per-attempt 过滤+冻结并防止环境自动扫描，不另建独立模型执行器。

## 5. 追加真实 Registry/SkillProjection 连接候选冻结 ledger

bridge/run.sh 私有 cwd/home/database、真实 production migration runner（43 项）和真实 M13 Registry/Projection/Adapters。候选 SQLite 表记录 attempt,bot,revision,runner,intentDigest,bindingDigest, stable sourceId,name,version,full package bytes/digest,conditional,reason，显式版本来自候选固定清单而非伪称 production Registry 已有 immutable version。合成普通可读 Skill 记录仅作隔离测试，不执行第三方方法。

复验 **1/1 Vitest 集成测试，8/8 观察组、exit0**，详见 bridge/result.json：

1. 直接真实 M13 prepare 看到 cwd 适用四方法，全部投影；证实现有按 cwd，不具 Bot/Attempt allowlist。
2. 候选 A/B/G 三个确定选择，经真实 Codex/Claude/AGY adapter 生成独立目录和实际 reference 路径，实际 SHA 从每项引用读出一致，未选方法不入目录。没有调用真实 native 模型/CLI；只能证明真实投影输出正确。
3. 条件方法需显式选择/理由，仅在返工 attempt 投影；首轮不含条件项。
4. 重名、缺理由及故障注入事务 rollback，无半条 attempt 或 binding。
5. 按真实 source stable ID、attempt key 和完整 intent；重复同意图同一收据，不同身份/改意图或找错 ID 拒绝。
6. 原源与附属文件都从 V1 改为 V2，源 id 不变、全树 digest 改变；旧 attempt 精确 V1、更新实例的新 attempt 精确 V2，使用旧摘要的新增启动拒绝。
7. 真实 registry 禁用、物理源缺失、同名项目源冲突均使当前新增选择拒绝；旧快照仅保留审计。
8. 实际磁盘 SQLite 关闭重开、43 现有迁移再次幂等运行、历史 attempt 和全树 bytes 一致；库 integrity ok。

**重要红测和边界**：第一次 bridge 是实际失败（red1/ 原日志）：私有 stage HOME + 原项目 cwd 仍自动扫描项目同名 Skill，重启历史候选无法真实投影。修正为候选每 attempt 的隔离工作根（绿），而非假称原 cwd 已经隔离。说明后续正式方案不能只换 HOME、过滤 registry；需真实 native project skill 发现策略、专属工作树（项目规则仍显式纳入）、禁止同名歧义/非选项隐式加载并实际验证。若选真实项目 cwd 必须提供精确同名来源处理和 native 真实消费验收；不能把本候选私有空 cwd 视为实际工作树已解决。

本候选保存快照 BLOB 及重现实证目录，在真实服务测试中只有 fixture 内容/版本，并非生产新表、执行授权、对主 repo 真实文件 OS-write 隔离。旧快照审计可读取不表示撤权后仍可重派发，生产需重派发前校验当前权限/状态、实际原生消费 marker 与已冻结源记录对应。

## 6. Orca/T3 记忆结构独立核查

见 memory-research/README.md，明确本轮本地 clean Orca 新 HEAD 与旧研究差异、真实 Bot Home 私有记忆/index/主题、群 pending 上下文（不等于共享长时记忆），T3 thread/provider/TaskFolder/context transfer 边界及待验。8/8 候选加载隔离通过，父任务另做正式候选迁移/事务/权限与恢复。完整本分工证据仅本目录指定文件；不归档 HOME、cache、tmp 或 node_modules symlink，不包含日常内容或密钥。
