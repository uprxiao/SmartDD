# I381 · A027 第二真实执行器技术交接

A027 现有 Codex 正式作者证据可保留。A77 缺 Claude SDK 的正式受限 Git 作者链，缺口横跨资格、实际启动、作用授权和证据。可优先接现有受管 Claude SDK 的精确工具入口，使真实 Claude 作者以结构化调用提供实际修改和测试，由独立断网的私有进程执行。应先证明原生调用及实际副作用能一对一归属原作者，再开放正式准入。此轮只读设计，无现行功能修改或新增正式通过。

[A027 原合同](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/测试用例.md:76) · [Codex 生产实证 IES156](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-IES156-20261212T022928Z-zsh-author-5pNUgv/README.md) · [D22 第二作者历史](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/技研/前置实验与结果_D22_20261204.md:26)

## 原业务及历史边界

A2.0 为 I/S，F1/F2 或 F3 新独立工作树，两种实际适用执行器分别验证。每条都须有作者自己创建行为测试、保存红测或缺失前置的实际事实、只改授权文件、运行自测并真实 Git 提交，再用正常结构化工具递交同一当前候选。核权威原生 tool、command、整数 exit、实际 SHA、精确权限和候选版本。写入、验证和独立审核各有事实。已有 Codex 单边符合实测范围。D22 阶段 1 的 Claude SDK `deepseek-flash` 在候选宿主确实用本人 Git commit 和 `wy_submit_work`，阶段 2 的 Opus 仅证明真实规划。原试验两次初始计划红，有一次批准重跑成功，运行时未自然发生需要返工的审核拒。D22 可提供样本、语义和实测判据，不能给当前 Claude 写权或替代现行 I/S。

## A77 失配及最小修改位置

| 正常链路 | 冻结源码的实况 | 推荐保持的边界及变化 |
| --- | --- | --- |
| Profile → 确认/预检 | `native-profile-qualification.ts:61–86,106–173,309–345` 已支持供应商 Claude reader，作者资格、试验文件及策略证明只识别当前 Codex。`native-document-work.ts:82–91,369–373,465–484` 也要求固定 Codex 作者 proof 和冻结写者 | 新增单独且带 driver 判别的 Claude 作者资格。绑定当前批准 provider/model/effort、SDK 和实际 CLI、包 Host contract、执行 worker/策略和真实正负探针。复用原读资格作为前置。给现有 UI 作者资格卡相应状态及真实调用说明，从当前目录和实名 Profile 正常流程进入 |
| 受理 → M14 工作副本 → 有效启动 | `admission-service.ts:345` 和 `main/index.ts:364–378` 在真实发行挂 Git scope。`agent/wiring.ts:215–221` 把作者投射只传进 `codexAuthor`，`profile-launch.ts:142–150` 只容 Codex，`managed-launch.ts:181–198` 已核实际有效配置 | 保留原准备、物理 checkout、批准代码写范围和发放事务。将作者许可做两支必选、可判别的类型及独立验证器，公共字段保存原身份。保留既有 Codex 兼容与失败关闭。Claude 只接自己专用 writer 投射，核实际 tool catalogue、transport、无内置工具和 worker 授权摘要；不得用无 driver 的可选策略落通用发行分支 |
| 原回合 → 实际作用 | `agent-run-service.ts:954–977` 只有 Codex 会话确认后准备独立作者进程。`context-runtime.ts:93–124` 只启动 `startMacCodexAuthorWorker` 和 Codex 协议执行器。`drivers/claude-sdk.ts:200–216,260–270,483–492,590–595` 管理态只接精确 MCP 宿主桥，禁内置工具、工作区扩展、用户规则和任意 Bash | 保留这个 Claude 管理态；加一组只向获准原作者暴露的专用宿主工具，驱动实际工具发起的明确动作，并把作用交由单一独立 OS 限权进程。复用 `context-runtime` 的当前材料读取/消费门，以及与原 M14 进程生死绑定的受理前/前置发放钩子。现成 `claude-managed-relay` 实际模型、档位、指令、精确工具清单同样核对 |
| Native Git 准备/登记 | `native-git-registration.ts:299–338,341–375,401–430,444–548,756–768` 的固定命令和工作策略均是 Codex。某些通用/受控分支可省 `scope.author`，当前正式入口不该利用它 | 保持原 `prepared`、工位接管、同发行事务及 `before-effect`。按 driver 分开精确协议、命令和验证，提升新 Claude 分支为真实作者同等门。保留独立对象库/父提交/CAS/候选校验和最终 Host 登记。当前原作者上下文 `context-runtime.ts:429–435` 给 Codex 固定命令而非一条通用终端指令，Claude 投射应提供专项动作而非复制 Codex toolInput |
| 真实操作 → 结构化成果 | `m14-evidence-authority.ts:40–74,86–118` 可查某些实际 Claude 工具项；`native-command-observation.ts:19–53` 对 Claude 的 command/cwd/exit 明确 unsupported。`m14-git-artifact-authority.ts:48–75` 需要当前确切完成的命令与实际 checkout | 只接受新作者动作由真实 Claude 本地工具回执与独立子进程原回执共同证明的专用来源。明确登记实际命令、工作目录、整数退出、完整原字节及原回执摘要。保持 `wy_work_submit_artifact` 独立，仍核 actor/Task/Run/binding/generation/nativeTurn、当前 commit、范围和干净态。普通 Claude 模糊命令和既有 legacy 仍 unsupported。专用真实性证明不会自动变成 A027 软件通过或质量结论 |

## 推荐接入形状

1. **先验证最小垂直证据。** 用正常受管 Claude SDK 和已固定的当前 CLI/SDK 版本运行单个合成作者资格回合。角色目录继续 `dontAsk`、精确工具白名单、无扩展/用户配置。由实际 SDK 工具调用通过现有桥触发一项合成已授权写入，另一次未授权写入拒绝。授权工具载体仅接收冻结业务动作及必要数据，按当前供应商授权范围传输原始材料。模型生成实际测试或变更字节，宿主负责检查并交独立 worker 写入。不得生成测试或业务修改来补作者动作。先在受控模块级测，再只由协调者实际运行正常 UI 验证。
2. **保留模型传输和文件副作用分离。** Claude SDK 按现有方式经已获准的受管供应商中转；模型进程只接冻结正文/精确宿主工具，不获取项目 checkout 权限。实际 writer 仅接经当前原 actor 绑定的窄请求，持私有 HOME 和固定环境，OS 层断网，零供应商、用户文件及账号。目标和配方由 Host 冻结。当前作者 `target()` 定义的实际 cwd 是作者 worktree，并由 `physicalScope/matchesScope` 核同一 dev/inode。双载体需像现有普通 Task 转团队分离源和执行目录那样单独登记两个物理身份，给 Claude 会话私有资料目录，仅 writer 持有 worktree；分别核启动时与操作时的实际 cwd 和授权，不把任一目录伪报为另一个。最小动作只需读获准文件、写获准的普通文件、按本票批准的本机配方运行作者测试、提交精确候选。可使用单一带严格判别体的正常宿主工具。任何请求都不接受自由 shell、任意 cwd/env、原仓路径、可执行名或未经预先批准的命令和参数。最小合成场景优先选随包 Node 配方，批准的入口/参数/runtime 与范围一致，作者可以在冻结许可内创建和修改测试。现有 `software-test-runner` 的快照自测和独立 QA 仍按各自门独立运行。
3. **共用物理限制，分开启动和协议。** 可从 `native-git-author-policy.ts` 提取无关 driver 的真实路径与权属检查，再分别投射。`mac-codex-author-worker.ts:39–74,108–150` 可复用经验证的 OS 文件限制和 PID/进程组排空思路。Codex worker 本身有固定包封装、执行身份和协议，不直接复用。新 worker 复现各保护，包括物理真实目录、不同根、只读与拒绝互斥、受限 scratch、拒 symlink/hardlink 和重绑定、拒原仓/共享对象库、其他 Work、原状态根、Git hooks/alternates 和未批准二进制。实际目标在准入、`before-effect` 消费时及开文件/执行前核当前 receipt 和对象身份。现有作者的固定提交调用保留单父候选、私有 index/objects、approved diff、确切 HEAD CAS 和候选 SHA。新 driver 由当前真实工具主动发出固定、有限的 Git 提交操作，独立进程执行并观察；Host 原登记只接受实际效果与原工具相符，并保留历史。
4. **桥接实际原生工具和实际进程证据。** 先用现有 SDK 本地事件验证顶层同会话 `tool_use` 与完成 `tool_result` 能与单次开始/终结的原作者动作对证。现有 MCP 请求 ID、Claude 块 ID 和 M14 item ID 属不同命名空间。必须证明实际框架能以宿主生成的单次关联和当前运行同时校验，或以本机工具回传的结构化原回执引用再与可信存储校验。不得由模型提供证明关联或成功字段。若 SDK 无法可靠绑定顶层工具事件，保留旧 unsupported，并停止发放该 Claude 写资格。OS 子进程的整数 exit 必须来自受管句柄。收齐不可变的调用请求摘要和前置回执、真实原生绑定、实际 pid/出生信息、实际参数/目录摘要、标准输出和标准错误边界、退出/关闭两段事实。缺失、截断、来自普通工具、未精确归属或未知均维持未确认。原生工具动作成功仅是一项事实，实际 Git 状态和独立验证另核。
5. **复用原生时序/生死模型。** 正式 `Work/Run/Ticket/Attempt` 与 `M14 Task/Run/Binding/Generation/Turn`、原生 session/turn、exact Checkout、Profile、当前读取周期、软件配方与 scope 均必须匹配。工作进程先完成原身份确认并预留，作用仅在实际发行和原 turn 进入 `started` 后打开。先写唯一 durable intent，再做一个实际副作用，再写原观察，重复或冲突绝不再次执行。角色或资料变更、压缩失效、暂停/取消/撤权、原联系关闭、进程或目录身份失配时拒新调用。使用原句柄撤销，证明本 worker 和子进程均排空、关闭承租再允许返工/重开。请求可能执行但是没有原 terminal 时保留 unknown，不发布或补证，不冒充失败后安全重试。恢复、原补交和自动派发继续走现行业务所有者与持久化策略。

这条路线需要确认真正的 Claude 原生工具调用、实际作者提供变更、同一角色实际测试及 Git commit 一起符合 A027 的原生证据要求。旧 D22 使用候选执行器。若产品要求观察 Claude 自身的内置 Edit/Bash 物理运行，现有管理态明确禁用；该方案需要先有可信的单独 OS 沙箱、实际非泛用的项目权限/固定命令和 CLI 字段证明，不能用 SDK 的交互 `canUseTool`、普通 `acceptEdits` 档位或模型终端文本替代。优先实现上面的窄工具方式，首次实际证据未达标时保留 A027 未通过。

## 可交回的最小红绿和正式复验

| 层 | 先留红及可能的控制 | 绿的必要观察 |
| --- | --- | --- |
| U 资格和投射 | 已核 Claude reader 在 A77 无写者资格；探针换 driver、模型/档位、供应商修订、主机/CLI/worker、策略、工具目录、未知原请求、伪造项以及 `unsupported-driver` 旧项 | 受控合成真实接线下具写者专项凭证进入正式预检。明确过期/不匹配维持失败关闭；无真实端配置时可验证输入边界而不启动供应商。原 Codex 所有现有回归继续绿 |
| I 发行与读周期 | 原 actor/版本或进程未附着，当前未读、压缩重置、另一 Work/运行、同键重复、撤权发生在插入意图后而实际 IO 前、启动和退出失配 | 原普通 UI/业务链真原 M14、实际 SQLite/隔离真实 Git，原确认与精确角色绑定。每个受管请求只产生一组原意图和实际终态。无授权动作导致零分派到 writer、零文件/Git 状态修改。使用受控 transport 时准确标 I |
| I 证据及候选 | 仅模型字样、普通 Claude 工具 item、不同回合或 role、原报文缺数字/完整输出、不同 basename/pwd/真实树、错误/重复 SHA、错误父、排空未知、工作树脏、未授权差异 | 正向实际写者生成测试与代码，保留同一测试的真实红/绿退出，实际候选在独立 Git 提交，正常 `wy_work_submit_artifact` 且版本与原操作绑定。原库/项目/分支/旧输出不变。提交门通过仍不代表独立审核通过 |
| S 文件与生命周期 | 实际批准目录的拒绝样本、另一 Work、原仓和读取可但写不允许区、私有 git 禁止目录、链接替换、未批准网络；只有安全合成目标，观察完整实际退出与作用 | 真实隔离进程低权限正写、原字节验证和外界物理不变；固定配方实际数字退出；本轮原进程/子进程完整排空。按原 A027 让 Codex 与经过本轮真实批准的第二执行器分别完成正向整链 |

优先复用 `native-profile-qualification.test.ts:213`（单独作者凭证）、`claude-managed-relay.test.ts:69,146`（精确白名单）、`codex-author-executor.test.ts:46,74,95`（原前置/实际退出/物理隔离）、`native-git-registration` 及 `m14-git-artifact-authority` 的准确物理候选和 scope 对照。封存 A77 批次未启动 App、Claude、供应商或 worker。生产、原回执和权威账均无改动。
