# I380 · M17 原 F1 跨执行器验收复核

本轮仅复核原 A2.0、脱敏归档和 A77 冻结代码。A002、A007、A010、A026、A027 当前均保留部分通过，新增正式通过 0。历史真 Opus 已证文档与澄清类能力。现有归档无法证明 A77 隔离实例内有持续可用且获授权的 Anthropic 供应商型 Profile。A027 另有当前生产的第二 Git 作者缺口。

[A2.0 原合同](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/测试用例.md:10) · [M17 需求 R07](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/需求.md:23) · [联合执行账](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/执行与缺陷记录.md:484)

## 原 F1 和各业务的剩余步骤

F1 的同一数据组合保留 P1/P2 两团队与独立 Work，P1 L、A/C 专业作者与指定 B/D 独审、P2 无关 E、同名对照、原 G/T/O/Q、冻结成员修订/SOP/实际权限/scope/适用方法。批准的真实 Profile 组合包含 Codex 和已证适用的其他执行器。R07 允许不同稳定成员用同一模型，仍需不同会话和真实独立角色。原合同未规定每张票、每一个 Work 内固定使用两种驱动。沿用旧证时，须满足该条实际业务角色、真实时窗或原回执的关系。以下分配是在一套隔离配置下的复验建议，均应在冻结团队前完成实际资格核对。

| 用例 | 已有可沿用范围 | 同业务下一步 |
| --- | --- | --- |
| A002 U/I/E | DEV32a/DEV45 已有真 Opus 普通群答复和准确 M14 读取。旧实包有未确认及取消历史，A77 有专业委派、补问、接力的受控正控 | 真实官方 G 先普通问答，再新目标。L 用 Codex，PM 用 Opus，另一个真实合格同行按需参与。完整留负责人澄清、专业意见、真实读取和汇总确认稿，保持未确认、零正式 WorkRun、零研发写入。取消独立草案并核历史和 Git。当前已冻结的原团队按原角色继续；跨执行器使用独立新团队。有必要的正式方法材料时先核本次供应商传输授权范围 |
| A007 U/I/E | B011/UI147/E148 已有实际同名候选、默认选择、配置变化零正式发行、明确重选和旧历史，均为 Codex | 先跑最短的顺序组。默认 A 用 Codex，显式 C 用 Opus。在同一冻结 Team 各完成独立文档 Work，核实际 M14/原生回合、模型、档位、冻结修订、scope 和单一实际实例。再复验撤去必要资格/配置变化后原键拒绝，并通过规则页重选同名实例，保留旧历史 |
| A010 I/E | IE120/IE138 有三条实际 Claude SDK 原生重叠 38.967 秒和 W1/W2/W3 原控制、P2 对照；供应商响应由本机确定性夹具提供，原正常关闭缺项仍在 | 同一真实时窗 W1 由 A/Codex 运行、W2 由 C/Opus 运行、P2 独立活跃。核焦点切换/历史/跨项目往返时无副作用，单独暂停 W1、取消未受理 W3，W2 原 Task/Run/Turn 继续，消息和计划独立。按正常产品状态收尾并记录原进程退出 |
| A026 I/E | IE363 已有真实 Codex A→B/C 两份交接、V2 当版双维审核、C 当版全文及 L 原职责交付。I379 用受控原生身份与真实宿主/SQLite 验证 @ 仅注解、原 child 递归派发及自由改图拒绝 | 复用这个非软件业务，A/C/L 用 Codex，B 用实际 Opus。A 本人向同一冻结的 B、C 交接，B 真实读取并对准确当前版独审，宿主在通过及原终态后才允许 C 接收，实际 C 和其原件归属和 L 实际派发/合同确认均保留。合并已核的当前负向，不再触发无关现场 |
| A027 I/S | IES156 已有当前生产 Codex 的红→绿、受限 Git、结构化提交和实际报告。D22 两执行器真实候选冒烟可供对照 | 原合同明确两个不同适用执行器分别完成写测试、红或缺项、编辑、自测、Git commit 和正式结构化提交。A77 第二正式写入入口缺失。先补受支持执行器的等效作者资格、物理 permit、命令/退出回执和同实际 Work/Task/Run/Turn/checkout/SHA 的权威验证，再用独立 worktree 分别真跑。Opus reader 或更换另一个 Claude 模型无法让现有作者准入成立 |

原 `A002/A007/A010/A026/A027` 分别位于 A2.0 第 36、41、44、70、76 行。现有业务守卫入口供协调者在最终包上重新绑定后复用。A002 参考 [原 A77 官方团队正常入口](/private/tmp/willyou-official-preparation-refreeze.zsbos6up/HANDOFF.md) 和 [原场景的冷接边界](/private/tmp/willyou-official-preparation-cold-resume.vk8f9lsm/HANDOFF.md)。A007 参考 [I360 双资格驱动](/private/tmp/willyou-role-focus-evidence.qpz66_w8/a76-a007-runner.mjs) 的 `executeA76A007`，首动作按两实际 Profile 的当前 `verified` 守卫。A010 参考 [I259 实时窗驱动](/private/tmp/willyou-mixed-focus.ya4dg8t8/run-a71-a010.mjs) 及[入口契约](/private/tmp/willyou-mixed-focus.ya4dg8t8/HANDOFF.md)。A026 参考 [I340 实际同版两路交接](/private/tmp/willyou-revision-verification.405m9wj2/HANDOFF.md)。A027 参考 [IES156 正式 Codex 原件](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-IES156-20261212T022928Z-zsh-author-5pNUgv/README.md) 和 [D22 原前置实验](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/技研/前置实验与结果_D22_20261204.md:26)。这些旧或现存驱动均保留原包绑定，迁至新任务前须校验实际源码、包、路径和资格契约。

## 历史证据可复用边界

| 原归档 | 已证 | 限定 |
| --- | --- | --- |
| DEV33a | `claude-sdk` 的真实 `claude-opus-5-5/high`，资格、同原负责人合法计划/正式受理、作者原文读取及独立 reviewer 原生会话 | Reviewer 有自身报告，缺完成目标独审判决和交付。退出使用测试清收，原角色/作用域固定 |
| DEV41 | 真实 Opus 资格使用当时新 Host 确认，真实文档 Work，同版独立原生复核 V1 FAIL/V2 PASS，结构化目标与原版本 ID/摘要对应 | 旧资格在不同 Host 已被真实显示为 unverified。原文档及当时外发边界限定，不能跨到 A77、泛化到软件写，也不能补本轮缺的同场身份 |
| IES30 | 真实 Claude 2.1.334/Opus 原生资格通过，有实际自然/手动压缩、恢复和当前合同作用回执 | 真实准备四次 HTTP 400，已定位 Bedrock `ValidationException` 请求格式，原 Work 零计划/Run。两种最简 `thinking` 对照均 HTTP 200，未定位具体字段。合成内存加密入口也不证明现存正常系统安全存储 |
| E55 | 当前电脑此前一次已批准合成 HTTP 200/SSE 及 Opus offering/high | 归档零凭据、零原生资格、零业务，不能接回早期已关的供给方式或由此判断当下服务必通 |
| D22 阶段 1 / 阶段 2 | 前置候选宿主上 Codex 和 Claude SDK `deepseek-flash` 分别真实测试/实现、Git 提交、结构化提交；真实 Opus 在阶段 2 仅做规划 | 前置宿主作用域/发放合同，A77 正式作者门不同。仅作为第二适用写作者的经验和断言样例 |
| IES286 等 | 有真实 Codex 业务和旧 DEV41 独立用途证据分别归档，例如 A029 的自动审业务 | 本轮按五项实际角色、实际操作或窗口的原要求核对。不同 Work 或构建的真实事实不生成空缺的原业务回执 |

## 正常隔离产品入口和本人前置

1. 由协调者用签名包新建专用隔离测试实例。先在「智能体 → 供应商」和 Bot 选档读取正常可见配置状态。已有获授权的隔离 Anthropic Profile、模型和档位可用时复用该配置，由产品核本包的当前回执。现有公开证据只能证明历史配置，尚不能确认可复用的当前隔离入口。新旧带身份的资格由打包主进程内容 SHA 绑定。
2. 若不存在当前获授权配置，唯一可能需本人补做的是在该测试窗口「智能体 → 供应商 → 添加供应商 → 自定义供应商」的真实表单保存已批准的 Anthropic 地址和 Key，按系统要求亲自确认保存。使用已获准的隔离配置授权入口也可。等待产品正常显示已经保存，并将配置交还协调者。凭据不经聊天。此步一次即可供上述可执行业务复用。
3. 后续由协调者在同一实例完成。「智能体 → 新建智能体 → Claude Code → 订阅或供应商」选择已获准的供应商，确认实际 offering `claude-opus-5-5` 及 `high` 可用。「Bot 配置 → 模型与 Skills → 本机 Agent / Profile」明确选择该模型与档位，在「原生执行资格」执行「验证原生能力 → 确认实际调用并验证」。已有 `verified` 时读状态/原回执。`unknown` 用现有「查询原验证回执」，保留该键及状态。Claude CLI 自身订阅、目录/连通或不同模型均没有当前产品资格。
4. 在同一当前 Host 核 Codex 专用订阅的精确原目标（历史样本为 `gpt-6.1-sol/high`，本轮以实时身份和实际 offering 为准）与 Opus 资格。A007 优先。输出实际 `driverId`、实际模型/档位、当前 Host 合同、资格摘要、冻结成员/Profile/scope 与实际业务 Task/Run/Turn。A026 可用同次隔离配置另建独立组，A010 需预留三实际并行时窗，A002 保持草案合同及获准外发边界。A027 的生产缺项单独处理。

A77 源码定位为 `src/main/index.ts:332–335`，`src/main/core/bots/native-qualification.ts:64–86`，`src/main/core/bots/native-profile-qualification.ts:61–86,91–105,124–156,332–345`，`src/main/core/bots/native-document-work.ts:86–93,538–550`，`src/renderer/features/agents/index.tsx:67–81`，`provider-catalog.tsx:139–158`，`agent-editor.tsx:81–110`，`src/renderer/features/bots/config-editor.tsx:68–80`，`native-profile-probe.tsx:28–40`。本轮未打开 App 或启动原生模型。生产、公共账和旧现场均无改动。
