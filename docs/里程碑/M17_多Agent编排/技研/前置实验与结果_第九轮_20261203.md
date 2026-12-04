# M17 第九轮前置实验与结果（2026-12-03）

**依据**：R0.3 / T0.11 / A0.10，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，分支 `feature/0.1.8`。承接 R5 官方研发 Skill 九个研究候选及 R8 同源合并私有条件式协调候选。三组独立隔离、零追加模型回合、未改生产或原型、不使用日常数据、不作正式开发与最终 Skill 选择。见 [冻结输入](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/input/SHA256.txt)、[轮次登记](../验收/并行测试/轮次/M17-T11-20261202T161938Z-cEjQck/轮次记录.json)、[总证据清单](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/manifest.json)。

## 1. 合并候选的更广既有组件回归（E01/E03/E08）

精确核对 R8 归档三补丁 SHA，并在**同一份冻结私有源码**顺序应用 R5 conditional、R7 terminal 和 R7 launch 原补丁。仅私有依赖、HOME/TMP/cache、合成 Profile/执行器夹具及实际本机相关 native PTY/Git/owned-command，未启用真实模型/外部服务/日常账户，原有测试文件与 HEAD 字节逐个相同。

| 原有测试组 | 实测 |
|---|---|
| Core（AgentTask/Run、M14、wiring、switching、宿主业务/权限、Git/owned-command、native PTY、项目资源等） | 16 个互异文件：332 通过、0 失败、1 原默认 gated skip |
| M16 schedule | 15 个文件：109/109，0 skip |
| Skills / native driver 合成协议、Registry/Projection | 8 个文件：193/193，0 skip |
| 合计 | **39 个互异文件，634 通过，0 失败，1 默认 gated skip** |

以上是合并源下原默认各组件装配，不代表全组件都已启用 M17 条件式协调或接生产 MetaLane。另分账复验：
- R5 原 C01/C03（实际服务＋离线 Driver）在合并源中 2/2（11 条刻意过滤），确认原 M14 同根独立普通并行、精确交接与 M16 实际 occurrence 执行。
- 原 `delegation-service.test.ts` 只挂现成 R5 conditional **单个构造参数**，原断言不改，44 通过、1 默认 gated skip。单独启用原第 45 个 P3 真实 61 秒时钟用例，1/1，通过；实测等待约 61060 ms，取得资源后的 handler 自身执行时间预算 60000 ms、effect 1。它是旧宿主业务真实时钟与合成 handler/Driver 验证，不是 M17 provider/token 成本或实际真人授权验收。
- 合并候选私有主进程 `tsc --noEmit -p tsconfig.node.json` exit 0、0 diagnostics；不是整个打包 App。
- 七个实际命令全 exit 0；默认 gated skip 与后续明确启用结果均保存，45 个既有断言在两次 conditional variant 已覆盖，不重复加到正式 A 数。

[完整回归范围、实际日志/清单和重放](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/regression/README.md)。E08 的既有代码候选兼容性证据显著增强；正式 M17 生产全入口接线、迁移、全部平台/真实 App 回归仍不在许可范围内。

## 2. 官方研发 Skills：真实本地完整来源与依赖审计（E05/E09/E10/R12）

从 [R5 来源库存与原九 Skill 研究包](前置实验与结果_第五轮_20261202.md) 锁定九项，不把候选调研当官方选择。只读指定本地源与明确引用依赖，不执行上游指令、脚本、命令、模型、不拉取未确认外部资料、不改安装或用户数据。

| 检查项 | 真实静态事实 |
|---|---|
| 完整源与版本 | 九个目录 22 个常规文件（14 Markdown + 8 YAML）与 R5 冻结 SHA 完全相同；Matt 八 Skill 的18个文件及目录集合与本地固定 Git commit 全匹配；PStack 四文件及安装 metadata 与 R5 相同，但安装镜像无独立 Git 元数据，上游 commit 未核。 |
| 包内资源 | 全包 Markdown 共 11 个真正相对引用，全部指向包内真实文件/目录；未把 fenced 示例项目路径、外部 URI 当包内缺失文件。额外对 8 个明确引用的非入选包、26 文件有限只读核查。 |
| 许可文本 | 两根 LICENSE 实际 MIT 许可、版权/许可 notice 条件、免责文本及 SHA；所选目录与祖先未见单独包级 NOTICE。不能据此省略 required notices、派生资源/最终分发许可核对；不作法务保证。 |
| 源显式调用 | 六个 SKILL frontmatter 明确标记 disable-model-invocation；其中五个另有 OpenAI YAML 明确 allow_implicit_invocation=false。其他未声明不得推定授权。 |
| 实际动态依赖 | 确定 9 条直接名称边。8 条目标未入选或有同名歧义；仅 implement → code-review 在九项中，但跨 Worker/独立评审角色，不能绕过宿主。另记录 7 条引用包后续名称边、60 个候选与16个引用动态权限/行为 source-line 锚点。 |

两次最终审计源码、语义输出和 JSON 哈希**逐字节相同**（`099e3e4fb86b23f3f25de0b928cdca404f2b539550b4df7ab4b173f455136206`）。首次 scanner 过宽、示例路径与外部 URI 分类修正及合成测试留证；未把外部 URI 当下载许可。参见 [逐项角色、输入、产物、依赖/外部作用、权限人工确认建议](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/skill-audit/README.md)、[最终事实](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/skill-audit/attempt-003/result.json)。

### 2.1 原包不能直接成为首期官方研发流

| 原始候选 | 实际局限及拟适配（未选择/未实现） |
|---|---|
| grill-with-docs | 仅 facade，引用 grilling（真人多轮与最终确认、子 Agent）和 domain-modeling（术语/ADR）；二者不在九项。改为宿主澄清/待人步骤及冻结术语决策草案，不由 Agent 自批。 |
| research | 动态资料和 fresh-context 子 Agent；拟由宿主分配只读角色、来源/预算，并输出带出处的指定本地研究草案。 |
| codebase-design | 核心设计词汇与包内辅助文档可作参考，扩展并行设计及修改/删除旧测试仍须宿主配额、范围和覆盖确认。 |
| to-spec / to-tickets | 都是条件依赖未选 tracker/setup，可能外部发布/标签、项目配置；拟改为本地版本化规格/DAG 草案＋真实用户确认、宿主校验，默认不发布外部事件。 |
| implement | bare name tdd 两个实际源冲突，并要求跨角色 code-review；明确选定冻结依赖，Worker 只完成当前授权 Ticket，不自行决定验收、不替代真实独立评审。 |
| code-review | 依 tracker/setup、双轴 fresh-context 子 Agent；复用审查原则和结构，宿主提供冻结规格、commit 与真实证据，控制授权、身份及独立性，缺规格/证据不放行。 |
| create-verification-skill | 实际上是生成项目 Skill/脚本、构建、鉴权、数据、验证与清理的流程，不能作为无约束的默认生成器；显式目标与受控范围、宿主审阅和真实执行分离。maintain-verification-skill 是可另选维护参考。 |
| retro | 引用未入选 writing-for-agents，可能检查会话与建议全局规则、安装和外部操作；仅按宿主选择的本次证据提出复盘建议，变更另授权。 |

结论：1 项核心参考可复用（扩展仍需适配），2 项需宿主适配，6 项不宜作为原样自包含/无约束工作流步骤。九项都是研究候选。真正官方 Skill/Role/Step 组合需明确源修订、依赖和 NOTICE，适配并保留上游显式调用意图，冻结实际适配文件、实测模型消费和授权效果后才能分发。静态发现不自动授权外部应用、子 Agent、命令、安装或文件改动。

## 3. 四个研究角色的实际 native 冻结包及支持文件证明

在私有目录将实际九源分成 planning（5）、worker（1）、verification（2）、closure（1）四个研究角色，每个加同一合成 mandatory 项目规则。创建 Codex plugin-free plain roots 与 Claude 私有 namespaced plugin，完整复制目录及本地许可证据，比较全树哈希；绑定 portable source ID、pinned revision、全文件 SHA、许可文本哈希，不在候选模板含实际本机绝对路径或账号。

| 判据 | 真实证据 |
|---|---|
| R01 | 九源完整 tree bytes、Matt Git blob、PStack 安装 metadata 与被冻结依据匹配；四角色的 portable binding SHA 可重复。 |
| R02 各四角色/R03 | 实际四个不同的 Codex app-server native empty thread/session，readOnly/never、同 thread/read metadata；前后 actual skills/list 对应角色准确选中冻结 name/path、mandatory marker，并未加载其他三个角色的九源候选；同执行 cwd 无关 native project Skill 仍可见。无 model turn，更不能称绝对排他隔离。 |
| R04 各四角色 | 实际 Claude plugin validate 与 session inline plugin list 精确返回各自 namespace/包/角色选中 Skill；不是真实模型消费或项目原生目录排他资格。 |
| R05/R06 | 修改私有 planning snapshot 的真实辅助文档时，SKILL.md hash 保持、native catalog 仍可列同 name/path，但完整 package tree digest 已变化；随后删除支持文件再次核实 tree 缺失（删除后不再发 native 列表），宿主必须拒绝。不执行实际 Skill 或 prompt。 |
| R07 | 同一 mandatory source/revision 重复引用可去重；不同内容同 effective name 冲突，实际 native catalog 即使可列也不能覆盖强制规则。 |
| R08 | 原九源完整 tree 与原项目 marker 未改变，私有快照变更独立。 |

两轮同源均 14/14，便携 bindings JSON SHA 完全一致 `68abd8af546db15778524f87b399422efedcd1b6124f43f3eb9c6d9f10f148e4`；真实 session ID/临时路径不同。RPC peer 确切组清理，单独 CLI 均已等退出；没有声称一般终端全 Session 收口。证据：[实验 001](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/attempt-001/result.json)、[实验 002](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/attempt-002/result.json)、[冻结绑定](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/attempt-002/candidate-bindings.json)、[实验脚本](实验/e05-role-frozen-pack-probe.py)。

**同源依赖处分审计：** 将静态审计最终文件（上述 SHA）、真实 role binding 与实际 native RPC 逐项比对，全部九项 tree hash 对齐，九条名称边逐条给未选候选处分方案（宿主步骤替换、明确源、隔离评审、后置可选；并非实际适配资源）。还核对六个源明确禁止隐式调用的 Skill 在实际 Codex native catalog 仍可为 enabled=true：这仅说明可发现，不代表已取得隐式调用授权或实际模型尊重标记；需存真实用户选择/受确认节点的作用权限与实际 executor 调用证据，不能靠 enabled 字段推断。最终静态审计 6/6 ×2、结果逐字节一致，rawCandidateRunnable=false、releaseReady=false、allDynamicDependenciesProved=false；缺任一观察名称边处分即不接受，全部实际发布条件仍 false。保留前版 5/5 和 shell 未执行的引号错误，未删失败。见 [最终处分与权限证据](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/disposition-attempt-004/result.json)、[脚本](实验/e05-role-dependency-disposition.py)。

## 4. 严格模型身份、授权与真实费用证据边界（E10/R07）

无额外 provider 请求，实际当前安装的 Codex CLI 在私有无认证环境生成 native JSON schema；选择 ThreadStart/Read、TurnStart/Completed、TokenUsage、ModelList、AccountTokenUsage 七套并保存确切 SHA。实际字段能关联 client-reported model/modelProvider、实际 thread/turn、usage token，但所核字段并不提供一个已验可信独立物理模型签发者。原 R4 两真模型和 AGY unknown 经原总 manifest 和选择输入 SHA 重新核对，媒体/权限/计量边界保持。

候选 contract test（9/9 ×2，JSON 相同）使用真实历史回执作非严格 shape 检查负向、使用严格标记 TEST_ONLY 的独立 fixture authority 模拟未来验证器：
- 两个历史真实独立 native session 可以满足候选 non-strict 最小资格 shape，但不是实际代码评审；真实 strict 无 authority 仍拒绝。
- 不信任文本或任意 native/client 字符串自称 provider-attested，必须从经配置并核验的真实宿主 authority 取得证明；本实验不存在真实 issuer。fixture authority 绝不在实际路径晋升为授权。
- 不同路由别名但同 canonical model identity、旧 profile revision/其他 session/attempt、损坏证明均拒绝（合成验证）。实际 provider 的 canonical identity/issuer/验证器契约仍待取得，不能把 test-only digest 当真实签名或安全认证。
- AGY 终态 unknown 与真实计量未知保留；Claude 客户端估计 costBasis unknown 不作为实际账单或硬额度保证。没有新增实际模型回合、0 个真实严格身份通过。

[实际生成 schema 与证据约束](../验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/identity-attempt-002/result.json)、[脚本](实验/e10-native-identity-authority.py)。这里只证明当前观测和拒绝策略，不能推断任何其他官方 provider 或未知扩展具备/缺失独立签发能力。本轮不浏览外部未选来源，不读取实际秘密、不自动替换模型/重试 unknown。

## 5. 收口

本轮比 R8 显著补强 E08（39 个既有文件 634 passed/1 gated skip，原 M14 conditional 全45个原断言分次实跑），E05/R12（完整实际 tree/命名依赖/动作边界/真实原生 per-role native 识别），E10（实际 schema 与此前真回执的独立证明边界）。技术判据分别计，不把原有原回归和重复试验累加为正式业务通过。E06 禅道后置。

仍须完成而不能伪造：最终官方 Skills 的范围/适配/NOTICE、未证上游来源及实际合法依赖执行；真实模型研发/评审预算授权、AGY 新独立验证与严格实际模型身份或经用户确认另建 non-strict 定义；一般交互 Session 的不可证明退出边界及 D04 策略，真实审批/并发/预算/退出清理等；P0.4 原型评审和正式开发、生产全域迁移与真实 App 全用例。未改 R0.3，更新 T0.12/A0.11 候选；**正式 M17 用例通过 0，实际 strict/model release 资格 0。**
