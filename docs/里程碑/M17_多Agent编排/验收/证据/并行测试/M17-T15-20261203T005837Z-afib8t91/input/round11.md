# M17 第十一轮前置实验与结果（2026-12-03）

**依据：** R0.4/T0.14/A0.13，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，`feature/0.1.8`。用户确认 D04 按需独占、独立评审两模式、同模型等级下限、自主范围和 D05 使用本机已配置模型、无固定回合数。本轮只做隔离研发技研、原型同步与测试，不动生产代码、用户日常任务/工程/凭据文件，不发布。分组最多同时三人，完成组释放后再领取后续独立组。见 [冻结输入](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T14-20261202T234337Z-caxe8a5v/轮次记录.json)、[总清单](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/manifest.json)。

## 1. E07 真实模型 + Git + 宿主证据闭环（候选，不是生产 WorkflowRun）

沿用第六轮离线脚手架；本轮在私有唯一根增加真实操作提交与完成时间、依赖 ancestry、候选源 SHA 与纯合成计算 AST 范围检查。先实际离线 preparation 走两条流程（明确零模型），再仅调用已配置的 RJModel Responses 的实际 Codex 0.171.0（gpt-6.1-sol、研发 low、独立 workspaceWrite、工具 networkAccess=false）及 DeepSeek Anthropic 的实际 Claude Code 2.1.334（deepseek-flash，review 工具列表空）。使用所选既有 env 中配置凭据，仅注入私有子进程，不读/打印密钥值；不宣称阻止合法模型 provider 请求。每次实际 operation 先持久登记，只有同一真实回执确认结果，unknown 不重发。host 执行实际 Git/unittest；研发只准编辑指定一个源文件，host 固定测试、集成和出具证据。两轮实际 CLI 角色不同、真实 session ID 区别，不把 route 字符串当物理身份。产物 [原始结果](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/workflow/real-001/result.json)、[真实单次账](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/workflow/real-001/model-operations.json)、[离线准备](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/workflow/offline-preflight/result.json)；原始脚本、命令、经净化 RPC 及实际证据随组归档。

| 场景 | 实证 | 判定 |
| --- | --- | --- |
| 单 Ticket | 初始冻结 fixture 真实 unittest exit1；真实 Codex 修改 pricing.py，范围检查/真实 commit，通过3个必需用例；真实 Claude review 自有 session 返回 exact integration commit+`pass`；用户原树 HEAD、暂存/未暂存、未跟踪文件和 index bytes 不变，冻结测试 SHA 不变。集成 `2a644e78a1ba8abeb601e821b3cbe99efd3f66b1`。 | 候选闭环通过 |
| 多 Ticket（A/B 独立，C 依赖 A/B） | 同一真实 Git repo 独立工作树中，两个真实模型回合提交/完成时序交叠 **16.503秒**，各只改指定 pricing/formatting.py。宿主实际合并、第三项 C 从集成确定 HEAD 创建工作副本，`git merge-base --is-ancestor` 分别证明包含 A/B 的确切 commit；C 在 A/B 的 native end 后 0.470秒才发起，修改 summary.py。实际4个用例由红变绿，冻结测试、用户主树保护，真实 Claude distinct session 对同一集成 `4a2fa637f59f053f45396c83fb90006512d00c4a` 返回 pass。 | 候选独立并行、依赖及关卡通过 |

全部6次实际 turn 取得终态（4个 Codex Worker、2个 Claude Reviewer），两条实际 test/independent review chain 均通过；6个真实 native root 按实际出生身份和 group exit 回执停妥。Codex 按每次 last usage 合计 46,792 tokens（非账单）；Claude 两组实际 usage input 1,862/1,996，output 278/228，客户端估算 USD 0.01626/0.01568、非独立计费 authority。原版 R6 fixture 的 `researchGate` 已有实际模型 positive，本轮不把这一 gate 升格为生产全 R15/E07；调度宿主/R08 正式 Evidence producer、完全真实权限/异常、真实 App、实际供应方模型/有效档位、严格跨模型正例仍需对应层验证。

**单独失败过的真实返工诊断：** 新 fixture 的阈值缺陷、真实初始红测与离线返工准备均存在；向 Claude 发一条只读独立旧版诊断（different op），90 秒无 result，native terminal unknown，原进程 exit143 且 exact owned group stopped/empty。该操作 ledger 保留 issued-unknown，未发后续修复/复审并未重试。不能把本地进程已停当供应方无调用或成本0。见 [原失败](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/workflow/rework-real-001/result.json)；后续另一独立同模型/不同规格实验不能关闭这笔未知回执。

## 2. E03/E05/E10 真同模型独立会话/档位与可恢复历史

实际本机 Codex model/list 返回配置 gpt-6.1-sol 支持 `low(default), medium, high, xhigh, max, ultra`。首轮预检因 ultra 说明包含自动 task delegation 停止（0回合），不能把模式差异当纯档位，保留该原记录；明确排除超出本实验边界的自动委派模式后，只验证 low、最高非自动委派的 max，不推断所有模型标签大小、不静默降级实际产品。三次真正提示均完成，实际原生 thread/current turn/私有 rollout 的配置/请求 effort 一致：
- Worker low 和 Reviewer max 使用两个独立 native session/独立私有状态，二者输入无互相历史；三次实际模型合成算式/marker 均精确返回。仅证明实际配置和原生回报选档一致，不能由输出或 thinking tokens 证明供应方内部有效等级。
- Worker 第一次已完成并有真实 rollout，正常关闭 native 进程后在原私有状态 `thread/resume` 返回原 native ID；第二个新 turn 不再提供最初 marker，回复准确回忆该 marker；同 rollout 记录两个不同 turn/context。R10 空 thread 缺 rollout 的失败事实不变；R11 只证明**已有完成回执和持久历史**的一条真原生恢复路径，不证明未知中断、所有角色变更/宿主 M17 恢复及权限已集成。
- 使用量按 3 turn 的 last 合计 32,945 tokens，非重复 thread total；5个 native root 均实际 stopped，私有 HOME/raw rollout 清除。真实严格物理身份与 vendor effective reasoning grade/实际账单仍不具权威证明；原生配置+实际 turn receipt 可作为受控选档证据，未知不自报合规。见 [完整证据](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/reasoning/README.md)、[实际结果](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/reasoning/result.json)。

## 3. AGY 实际终态、权限与 Skill 边界

真实 native ACP、已有配置 GEMINI_API_KEY/现有正常网络；R4 旧 op unknown 不重发，准确旧 process group 实际再次核验 stopped。两项不同新操作：
- 首次新私有 session、native auth、实际配置 gemini-3.8-flash、medium 选择以及唯一合成私有 Skill catalogue 命中；实际 ACP end_turn、native usage input 10,007、output 290（含 thought 206）、total 10,297。真实 Skill read_file 触发私有精确文件的权限请求，明确拒绝而 tool failed，未得到 Skill marker；这是实际权限拒绝/模型终态的正向证据，不是内容已消费或权限允许。私有 journal 曾503，后来仍 terminal。
- 第二项不同合成受控 read-once 能力：新独立 session+Skill，前置成功，120 秒 native prompt timeout，无 assistant/permission/terminal、未授予任何权限，journal 三次503及未分类 failure。保持 unknown、不重发。context used=0 不是账单零。两次及旧 R4 精确组均 stopped，runtime 已清理。
- AGY 已从「只有可选模型、R4 结果不明」推进到真正模型终态/usage/档位选取/工具拒绝回执，但正向 Skill 消费、受批准执行及严格物理身份、有效 grade、账单仍不足。见 [组结论](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/agy/README.md) 与两次净化原始 ACP/离线核对。

## 4. R0.4 → P0.5 原型同步（合成，不接真实模型）

默认独立评审，另可保存严格跨模型定义；显式成员/模型/推理等级合成配置及档位顺序；同模型评审不得低于实际相关研发档位，最高匹配、已知固定档、未知阻塞；跨模型档位标签不横比，严格身份未知不降级。第一次预检核冻结默认，计划二次预检核实际 Ticket 成员档位（包括用户显式选更高档），合成 Evidence 关卡再核真正模拟结果等级/会话/版本。严格节点有可核生产者时不强制两个评审槽位，多个槽位按定义核验；M14 普通并发与独立工作树原则、依赖等候和冲突资源策略展示区分。手工模拟驱动仍只是原型，不意味着生产要求用户代为修复。

保留 P0.4 12原始文件冻结 SHA/可恢复快照、原图及旧验收记录；旧定向19断言中1项因**原默认严格政策已被用户修改**而红，其余18通过，后续新覆盖显式严格保留，不能用改变预期掩盖缺陷。最终：
- 合成配置/状态机 Node **23/23**（包含等级 check、多任务二次预检和实际结果篡改低档拒绝）；共享预览相关 M14/M13/M9/预览等 **392/392**、0 skip，同源最终 Vite build 0。
- 真实本机 Chrome 的隔离原型浏览器两组脚本 final exit0：角色/配置/低档拒绝/最高档可用/已知固定档/未知档阻塞/严格同模型阻塞；完整单/多 Ticket、资源/依赖、未知、局部返工、关卡和浅色窄屏；26张该版本截图及精确 SHA/IHDR。Vite 专用 listener exact PID 已停止、浏览器 context 均关闭、生成构建清理。
- 见 [P0.5 说明](../原型/原型说明与变更.md)、[实际原型结果](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/prototype/result.json)；本地合成数据不等同生产 App、真实队列能力、真实模型档位/授权或开发验收。正式通过0。

## 5. E05 官方候选独立上游溯源

R10 两准确公开源在完全剥离代理的隔离环境实际超时，不改历史事实。本轮核对当前环境已配置、无认证的 loopback 公开网络代理及原 NO_PROXY 规则；在私有 bare repos 无账户、无重定向、无额外 ref、无脚本/checkout 下对同一准确公开 SHA 做各一次新读取，成功取得实际 commit/tree。为每来源从已验证 tree 指向的限定 R9 OID 再一次 batch 请求实际 blob，实际 exit0。

- PStack 公共 exact commit `25abb38559ddbabec563646224d09eff9a250eca` 实际 tree（见组证据），7 个实际限定 blob（4个 selected 文件、2个引用文件、LICENSE），content SHA256/canonical SHA1/file set/mode 与本地/R9 **全匹配**；实际对象范围1commit/135tree/7blob。声明 v0.15.36 的 tag 关联未额外 fetch，仍为 metadata 声明。
- Matt 公共 exact commit `fe3b143d813e0d9f0b22531e4e4c5f239745d643` 实际 tree，43 个限定 blob（18个 selected、24个引用、LICENSE）**全匹配**；对象范围1commit/101tree/43blob。
- 两个实际根 MIT LICENSE bytes 一致，限定目标/祖先没有额外 LICENSE/NOTICE 命名路径；50/50 真公共 blob，不仅 tree hash。两次对已有实际对象的离线核对一致，normalized SHA `f08d4d463f77489510ba076c4c8fd59f41a3695a06d27657e85a66b0fccc7a4d`；私有对象库已删除，保存可追溯 hash/receipt，无第三方 raw blob 或日常数据。**独立公开 commit 与本地候选来源证据已补齐**；不推断 R10 超时根因，不把 MIT 文本匹配当最终分发审核或全包运行/依赖验证。

见 [公开核验组证据](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/provenance/manifest.sha256.txt)（实际 acquisition、复核、离线 replay 和清理）；R9 原依赖不自包含结论有效。

## 6. R05/R08/R09 的实际计量归一化（A25）

对本轮已归档的前12项实际操作（E07 6、旧版诊断1、同配置档位/续回3、AGY 2）读取真实 receipt；不混入额外后续组，不做追加模型回合。按 immutable op + native session/turn 或明确单次 RPC 绑定、来源文件 SHA，取 Codex per-turn last（不重复累计 thread total）、Claude 实际 native input/output/cache/thinking 分项和 client estimate、AGY 真 terminal usage，保留 actual billing unknown。两次实际 SQLite 测试同源结果逐字节一致：12个首次事实、12条同 receipt 重放不重复、明确1合成不匹配冲突单列、重开12条不丢，2真实 unknown 未记0。

| 原生执行器 | 本组实际发起/终态用量/未知 | 实际 native 用量（仅同类聚合） |
| --- | --- | --- |
| Codex | 7/7/0 | last 79,737 total，79,464 input，273 output（其中62 reasoning）；不是实际费用 |
| Claude | 3/2/1 | input 3,858，output 506，thinking 406；两个客户端估算合计 USD 0.03194，真实 costBasis 未证 |
| AGY | 2/1/1 | terminal 10,297 total，input 10,007，output 290（thought 206）；另一次 context used=0 不能计0 |

不同供应方计量单位/包含关系不统一，不产出冒名总账单或硬金额封顶。unknown→后获真实权威终态的收口需另行核实，不由此 immutable observation 重放探针证明。见 [脚本](实验/e10-native-usage-normalization.py)、[实际归一化结果和源 SHA](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/usage/result-002.json)、[同源复验](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/usage/repeatability.json)。

## 7. 独立同配置模型的实际负评、返工与复评（不同 fixture，保留真实写入失败）

为验证 R0.4 允许同模型不低档的正规独立评审以及负评返工，在**另一全新隔离项目/threshold=2000**执行，非复发 §1 Claude threshold=1000 未知操作。实际 model/list low/max 条目，原项目冻结 staged/dirty/untracked/index；宿主真实红测 7/8，实际 max 独立旧评审正确判定 exact old commit 的阈值失败。

第二次真实 native low Worker 回合完成并给出正确一行 patch，但 actual fileChange status=failed、原生 Failed to write file，Git 目标源不变。保留实际红/失败；补验额外私有嵌套 sandbox 的 benign 诊断（单层允许私有、保护 host，双层 smoke operation not permitted，不能断言真实 Codex 内层具体根因），不关闭实际权限或重发原任务。经明确研究范围，宿主从原实际生成 patch 回执中提取限定路径/单 hunk，真实 git apply --check，经过本机纯函数校验后在 private worker worktree 明确宿主介导应用；真实冻结8/8通过，新 commit `63a21302bb7957b96850fb0c2f509f41961c1290`，用户模拟主树状态完全不改。第三次实际 fresh max Reviewer（distinct native session，未提供旧评审文字）核新确切 commit，返回 PASS/正确200 boundary；原旧评审版本不可作为新 Gate，host 真实验证 green/旧证据失效。

这是实际模型发现问题、产出修复建议，**宿主介导写入**、真实测试及独立重新评审的候选正例，三次新实际回合均明确完成，实际 requested/native/turn_context max/low/max 一致，last native usage 合计 34,420 tokens；4个实际 native root independently observed stopped；native Worker 直接 edit **失败**，不将 host-mediated 结果冒充直接修复。直接 native Worker 正例在 §1 独立实验；生产实际的返工服务与宿主 patch 接受权限仍需正式接线，R0.4 同配置 alias 的 native 档位可核，不证明供应方物理身份/内部 effective grade/真实账单。具体原始事实及权限诊断见 [同模型返工组](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/same-model-rework/README.md)。

## 8. 已核公开 Skill 的一项实际宿主适配及模型消费

对已核实 public pin/MIT 的 Matt `code-review` 选择 R9 已判为 host-adaptation-required 的一项。基于固定目标与 Standards/Spec 分轴、缺规格不算通过的原则，写独立最小研究用内容，将 tracker/setup/子 Agent/写入与外部动作排除。使用真实 Claude 私有独名 plugin，真实 validate、session inventory 和 exact namespace（其他 native built-ins 仍可见，非排他）；限定 `--tools ''`、MCP 空、one turn、仅获准既有 DeepSeek route 配置。

实际 synthetic frozen Git diff 改 >= 为 >，宿主独立真实 red 行。仅 Skill 文件含私有随机 marker，native explicit slash prompt 不含 marker。真实 independent session/actual terminal result 的 JSON 同时准确给出 Skill marker、冻结 target commit `801e1312…`、Standards pass/no findings、Spec fail（amount=100 expected true actual false）、decision request_changes；宿主真实红证据和 frozen Git tree 不变，实际工具调用0、真实 root 停止。native reported usage input2193/output211（thinking69），client estimate 0.01624 USD/non-billing；真实 stderr `unrecognized_model deepseek-flash` 警告保留，不从 init/display 或本次正确答案推断严格模型身份/账单。结果证明这**一项实际宿主适配候选**的真实原生加载、显式实际消费及正确负评，而非仅 Skill 出现在列表；不代表其余8项、最终官方 pack/全部依赖、真实生产授权、严格身份、真正账单或允许分发。见 [实际源适配组](../验收/证据/并行测试/M17-T14-20261202T234337Z-caxe8a5v/adapted-skill/README.md)。

## 9. 初始评审缺口的收口与正式边界

| 初始缺口 | 经过十一轮后的实际最高证据及落地决定 |
| --- | --- |
| 真实证据生产者 | 真宿主执行实际红/绿 Git 检查，实际冻结 source/test output/commit、独立模型同版本评审；正式 producer/Gate 待接线 |
| 权限提升与状态机 | 现有实际原生命令/协议夹具、AGY 真工具拒绝及安全边界；D04 已授权范围自主、扩大权限待人，正式 Run 映射/过期回执待接线 |
| 成本预算 | 三 provider 真实 native usage、2 unknown 不计零、真实 receipt 与候选 SQLite 重放/冲突，账单/硬额度不冒称已证 |
| 同数据多宿主 | 实际 Electron gate/SQLite 内核与 native owner、legacy writer 反例，必须统一所有生产入口/独占维护 |
| 应用退出/恢复 | 真实 exact root 停止、零-turn空线程不恢复 vs 已完成持久历史真 resume、未知不重发；生产 App 生命周期未验 |
| 停滞/超时 | 实际 native timeout/503 及 unknown 有证；不把超时当成结束或费用0，D04 有界自主/待核政策，正式警报/取消服务待接 |
| 同项目多个任务及 Run | 真同 repo 独立 worktree 和回合时序双 ancestry、共享 Git 元数据双向候选、conditional兼容旧并行；两实际 WorkflowRun/通用终端强证明未有生产实现 |
| 迁移与回归 | 真 SQLite旧迁移器43 SQL/旧writer、独占维护门原语、合并私有源既有634/1 skip、M14原断言45/45；正式 schema/IPC/migration及全App未开始 |
| 严格跨模型与同模型等级 | D04默认普通独立、严格可配且不降级；实际两模型候选独立、同配置实际 low/max原生回执和 P0.5 grade guard；供应方严格身份/effective grade 仍非真实证明 |
| 保留清理 | 本轮实际私有资源对号清场；D04保留用户历史/未核资源、只可证安全才回收，正式工作区生命周期/默认空间策略待产品实现 |
| Ticket 指令授权边界 | 母 Run 限制+冻结 Ticket 条件、实际 native limited writes、工具拒绝、host-mediated 明确区分、候选合同；正式全宿主不可扩大权限与证据仍待验 |

**进入正式评审仍需明确：** R0.4/P0.5/T0.15/A0.14 的评审与正式开发授权（不是用户还要替工程决定普通技术参数）；生产真正实现所有入口、迁移和 App 验收。当前严格跨模型正例在不透明 route 下仍不具 authority，应按已确认定义硬性阻塞，不会堵死默认允许独立会话的模板；AGY 正向 Skill/读取能力仍未证明（503/unknown），可支持的原生能力按实证标注而不能假装等效。最终官方完整包与实际所有角色权限尚须完成，不能因一个适配实证变为内置已发布。具体默认额度与未能证实的外部终端隔离作为正式实现约束/实测项，不从合成数量推断。本轮共16个实际新模型操作，14有真实终态（包括实际失败工具/权限结果）、2 unknown；不把终态数当用例通过数。**十一轮研究不等于 M17 正式开发、A 用例全层通过、正式验收或发布。**
