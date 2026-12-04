# M17 开发前技术专项第四轮（2026-12-02）

**范围：** 用户设定持续目标“继续，帮我把所有的验证都验证完”。本轮在既有研发范围内独立验证真实执行器测试配置、实际本地强制只读、真实跨进程维护门以及 E07 研究级完整流程。依据 [R0.3](../需求.md)、[T0.6 历史](历史/技术方案_T0.6_20261202.md)、[A0.5 历史](../验收/历史/测试用例_A0.5_20261202.md)、[第三轮](前置实验与结果_第三轮_20261202.md)，现行候选 [T0.7](技术方案.md)、[A0.6](../验收/测试用例.md)。

## 1. 基线/边界

- feature/0.1.8 / HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7，生产源码与 HEAD 一致，未改现行 R0.3 规则与 P0.4 原型。macOS arm64。三个 Agent 分组：协调者逐个实际原生执行器（每个一次简短 user turn，不读/复制日常 App 凭据，不自动重发未知回合）、独立本地多进程维护门、独立完整研发候选闭环。
- 真实模型仅使用已有环境明确命名且项目有测试路由依据的配置：DeepSeek Anthropic 兼容路径（Claude）、RJModel Responses 路径（Codex）、Gemini API Key 原生 ACP（Antigravity）。独立 HOME/配置/空白合成项目、没有用户业务数据、没有日常 App 登录/存储，命令和证据仅保存配置名称、非秘密指纹及脱敏原始回执。扫描实际环境测试 Key 的精确值，原件未含值。
- [冻结输入](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T06-20261202T151924Z-yo5afw/轮次记录.json)、[完整证据清单](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/manifest.json)。真实模型 2/3 完成；AGY 已发一次模型回合但结果未知。另有实际命名只读 1、候选预检 10、实际维护门候选 12、实际 Git/测试离线 Worker 候选闭环 12 项技术判据。重跑不重复计数。**无完整 M17 正式业务验收新增通过**。

## 2. E05/E10：真实模型、实际 Skill 消费、身份/用量（A11/A17/A27）

三者的 Skill 只含随机研究标记，原 user prompt 只指明 Skill，不含随机标记；判断仅采实际 assistant/result，不把本地文件或 user prompt 当实际输出。每个执行器只有一个 user prompt；原生工具自身可能重试，实际计费由供应方决定。本轮限额是发起次数控制，并非硬成本封顶。

| 执行器 | 真实实际结果 | 仍未证明 |
| --- | --- | --- |
| Claude Code／DeepSeek Anthropic 路径 | 2.1.334，实际 init 的 sessionId 与终态一致、原生 model/assistant model 均为 deepseek-flash，Skill 真实 init 清单含 `m17-research:proof`，`tools=[]`，显式 Skill 调用后实际返回随机标记、success、exit 0。原生 usage input 1392/output 154，端报告估计 USD 0.01081，costBasis=unknown；没有第三方工具动作。 | 不能将原生估计金额当真实账单；不能由模型名称推断物理模型/严格跨模型独立性；tools-disabled 不等于原生 OS 写权限试验。 |
| Codex／RJModel Responses 路径 | 0.171.0，两层实际 native thread/turn ID 匹配，挂载冻结 Skill 后 `turn/start` 完成，实际 assistant 返回随机标记，原生只读 `approvalPolicy=never`、readOnly/networkAccess=false；返回配置模型 `gpt-6.1-sol`/指定 provider。原生 tokenUsage total=11084（input=11068, output=16；cacheWriteInput=11065 依原字段记录），未报告实际费用。 | 该 provider 为第三方网关，label/receipt 不能证明物理模型；实际模型回合未提出无权写动作，不能宣称真实模型工具沙箱判据全部通过。 |
| Antigravity／Gemini API Key | 1.5.14，ACP v1 `authenticate` 返回结果，`session/new` 返回实际 sessionId，真实可选模型并绑定配置 `gemini-3.8-flash`，原生 `available_commands_update` 明确含 M17 私有 `m17-proof`；本次单次 `session/prompt` 等待到时限仍无完整回执，只有 context usage_update used=0/size=1048576，无 assistant marker、无终态。按原操作状态未知处理，未自动重发；原生自有进程组实际已停。 | 不知道供应方是否计费或执行完成；context usage 不是模型用量账单，不得结算为 0；未验证实际 Skill 内容被模型消费、模型身份与真实工具权限。 |

原件：[Claude actual](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/claude-attempt-001/result.json)、[Codex actual](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/codex-attempt-001/result.json)、[Antigravity actual](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/agy-attempt-001/result.json)、[原始 ACP 及目录/usage 证据](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/agy-attempt-001/acp-redacted.json)、[独立离线归纳与真实进程清场](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/native-receipt-summary.json)。脚本 [e05-live-skill-confirmation.py](实验/e05-live-skill-confirmation.py)；每份原件附实际命令、原始脱敏结果、脚本版本和清单。

### 实际本机 Codex 强制只读原语

真实 native CLI 使用私有配置的命名权限 profile（继承原生 `:read-only`）。在同一合成目录，宿主对工作目录及相邻私有目录先分别写入并删除探针，证明路径原本可写；原生 sandbox 实际读 canary 成功，随后对两处新建文件写入均返回 errno=1，宿主核实零文件创建且两文件 SHA 不变。试验完全离线，无模型请求。初次两个旧 CLI 用法/配置错误保留，使用实际本机命名 profile 约定再成功并独立复跑取证。此为 OS/原生沙箱原语，不是由实际模型发出的工具写尝试，未把 Claude/Antigravity 视为可信只读。

[真实最终结果](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/sandbox-attempt-004/result.json)、[命令与原始输出](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/sandbox-attempt-004/)，[离线复跑脚本](实验/e05-codex-native-readonly.py)。

### 真实回执样本上的候选启动预检

对三个实际原件的清单哈希逐项验证，核原始会话、turn、模型/目录/使用量；在其上用候选域规则运行 10 个判据：零/一个槽位拒绝，两份真实不同 session 在只要求独立会话的候选策略下可组合；严格物理模型身份拒绝、重复 session 拒绝、AGY 终态未知与 Skill 消费未证明拒绝、配置修订变化拒绝、强制工具约束未证明拒绝、真实硬成本未知拒绝。用量样本实际；选择组合/策略是候选规则，不是真实 M17 UI 预检或软件评审。两次真实测试 session 内容互不相同，不可拿来给后续 E07 代码项目充当真实评审证据。

[10/10](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/preflight-attempt-001/result.json)、[复跑脚本](实验/e10-preflight-live-receipts.py)。

## 3. E01/E03/E08/E09：实际本机多进程维护门

使用冻结 HEAD 的实际应用子域 `withCoordinatorLock`（持久 SQLite 内核独占门闩）、`sameGateBinding`、真实 MacProcessIdentityReader、Electron-as-Node/better-sqlite3；候选持久 workflow owner/epoch、业务收据、维护事务在独立库。所有进程与路径本轮新建，不用日常数据。这不是将现行 M17 接入了真实 App；只有遵守相同协议的竞争者会受门闩。

| 组 | 实际结果 |
| --- | --- |
| G01–G05 | 已核实原宿主出生身份与其持有两个 fixture SQLite 文件（对已确认 PID 的局部 FD 观察），真实竞争进程在旧宿主 live 时 RESOURCE_BUSY、旧库未变；取消等待不抢占；有序关闭后同门闩 inode 顺序交接，旧 epoch 写入拒绝，合法新 owner 候选迁移保留旧行。 |
| G06–G08 | 实际前宿主创建持久 attempt/派发收据后发生本轮有界真实进程故障注入；精确自有宿主死亡使内核门闩释放，但独立 fixture actor 仍可存活。新 owner 必须显式把业务结果标 unknown，拒绝迁移/新派发/旧 epoch；不是既有宿主退出而业务已完成。 |
| G09–G10 | 错误收据拒绝、独立准确的 dispatch receipt 仅确认派发；独立终态收据也不能代替外部 actor 排空证明，只有终态和准确 actor 已停止均满足后才允许候选收口/迁移。 |
| G11–G12 | 恢复后实际正常退出/重开保留旧数据及门闩身份；两个新进程争夺完全新建门闩，只有一个先获得、另一顺序获取，inode 始终同一。 |

[最终 12/12](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-GATE/attempt-005/result.json)、[复跑及范围](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-GATE/README.md)、[重复性](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-GATE/repeatability.json)、[清场](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-GATE/group-cleanup.json)。首轮 11/11；第二轮尝试 native sqliteFiles 观测时发现该 helper 有 Codex 状态库名字 allowlist，不覆盖普通夹具库、判据缺证据（非产品缺陷）。保留原件；改用同一真实进程和私有文件身份的缩小范围只读观察，后续 12/12，最终相同脚本在两个独立私有根复跑且归档 replay 可运行。证明可复用内核门闩原语及必要的双重 owner/业务终态条件，尚需使全部实际 App/资源协调/迁移入口接入同一协议。

## 4. E07：真实 Git 与实际测试的研究级完整研发闭环（A05/A06/A12/A19/A20/A21）

候选完整流程 `Workflow Run→静态 13 阶段→确认计划→Ticket 与 Attempt/receipt→真实集成→实际测试与独立 fixture 评审→宿主 gate→候选交付/复盘`；使用真实 Git worktree/SQLite/unittest 与多个真实本地宿主/Worker fixture 进程。Worker 输出为确定性离线代码操作，不是 LLM；正式模型独立性 gate 始终阻塞。**不以候选成功改写 R0.3 真实研发验收通过**。

| 判据 | 实际结果 |
| --- | --- |
| W01/W02 | 冻结输入、合法阶段/依赖、计划确认和操作键，重复确认幂等、不同意图拒绝。 |
| W03 | 单 Ticket 真 Git 提交、实际完整 2/2 测试；不足证据拒绝，工程和需求 fixture 分别执行后候选关卡通过，正式模型独立性未通过。 |
| W04–W06 | 多任务 A/B 两实际进程同时就绪、独立 worktree；依赖 C 等 A 成果，实际 A SHA 为 C 的前置；宿主一个进程在可靠收据已写后退出 74，另一进程重开从同收据续结不新发，另一个没有可核收据的独立 Run 保持 unknown。真实集成祖先版本齐全。 |
| W07–W09 | v1 实际五用例中两项失败，独立需求 fixture 不通过，宿主拒交付；明确 A/C 返工，B 旧独立成果仍保存；新 v2 运行真实 5/5 用例，旧版本/自报/错版本/只标 host 未核原件的证据均拒。新的验证及独立 fixture 评审完成后候选关卡通过。 |
| W10/W11 | 两个候选成功 Run traversed 13 阶段；检查实际命令、PID、cwd、数值退出、完整用例、stdout/stderr 和校验摘要；修改数据库 hash 不能通过。原模拟用户主 worktree index/HEAD、staged/unstaged/untracked 内容不变。 |
| W12 | 独立 Run 两个实际 Git 提交造成真实 add/add 冲突，MERGE_HEAD 与 unmerged index 存在，未生成集成版本/证据，拒交付而不自行处理冲突。 |

[最终 12/12](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-WORKFLOW/attempt-005/result.json)、[原始完整范围/复跑](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-WORKFLOW/README.md)、[重复性](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-WORKFLOW/repeatability.json)、[清场](../验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-WORKFLOW/group-cleanup.json)。首轮语法前置失败、无测试；之后 10/10，再扩原始命令结果反证和真 Git 冲突到 12/12，最终双独立实际复跑同脚本、关键 Git 与 synthetic bundle SHA 一致。每次 22 个自有 worktree 已清理，9 attempts/8 receipts（1 缺失）、3 integrations、3 gate records；不交付 unknown/conflict 两个独立 Run，无真实用户仓库或发布。真实模型 Skill 的另一个任务结果不能冒充此合成项目代码的实际独立评审。

## 5. 收口剩余门槛

- 本轮把原生目录验证推进至真实 Codex/Claude 模型有效消费，实际原生用量和 session/turn 绑定可核；AGY 认证/目录可验证但终态未知。需真实模型预算明确后对其独立新场景做额外验证（不得重发原未知操作）。严格物理身份不可由显示名、网关别名、模型自报或不同 test session 冒充；未证实的严格策略应保持阻塞。
- 已有实际宿主内核门闩候选可复用路径；仍需在隔离生产候选中验证共享资源 owner、事务准入/pre-run 回滚、实际同一数据身份所有旧写者接入维护门（第三区风险）及 Team/Workflow 最终实际 schema。正式 App/M14/M16 回归必须在真实实现后执行。
- E07 已具有真实 Git/测试及失败/恢复的确定性候选闭环，真实模型研发/独立评审在**同一实际规格、Ticket、代码提交和证据链**上的执行仍缺。实际测试项目、额外模型预算、严格策略/错误处理等 D04/D05 需明确；当前无正式开发授权。阶段不宣布技研完成或正式验收通过。
