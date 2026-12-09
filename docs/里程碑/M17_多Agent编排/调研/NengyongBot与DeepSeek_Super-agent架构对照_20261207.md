# Nengyong Bot 与 DeepSeek Super-agent：M17/M18 架构对照及借鉴

**2026-12-07 · 独立调研，供评审。** 不改变已确认需求、D37 决定、D41 用例基线或正式开发授权。

## 1. 研究依据与总体判断

- **Nengyong Bot（能用 Bot）：** 本机 `~/hx/3.GitHubProject/nengyong-bot`，`main`，固定提交 [`fa9f913a2f5aa46435e5a491fe7c114b01396c38`](https://github.com/zhukunpenglinyutong/nengyong-bot/tree/fa9f913a2f5aa46435e5a491fe7c114b01396c38)，`package.json` 显示 1.0.0-beta.6、MIT。对照 README、实际数据结构、调度/工具实现及相关测试源码。没有安装、启动、接入模型或运行其测试；以下实现事实为该快照的静态证据。
- **DeepSeek Super-agent：** 核对 DeepSeek Harness 团队的 [官方文章《Super-agent 设计探索：迈向更自主的 Agent 系统》](https://www.bilibili.com/opus/1265361021143351318)（官方号 DeepSeekHarness，2026-10-31）及 [官方公开原型 dsh-superagent-prototype](https://github.com/deepseek-ai/dsh-superagent-prototype)（MIT，2026-12-07 阅读 main 的 README 和设计/架构文档）。原型只实现文章的部分设计，不是正式 DeepSeek 产品。未运行该原型或验证官方内部系统。
- **WillYou 对照依据：** [D40 统一问题清单 §5.4](../../../review/D40_真实团队协作流程观察与优化问题清单_20261206.md)、[M17/M18 联合开发规划 V0.1](../技研/M17_M18联合开发规划_D40复盘_20261207.md)、[D41 计划](../技研/实验计划_D41_20261207.md)、[D37 已确认方案](../../M18_Bots数字员工/技研/五项待定方案联合评审_D37_20261205.md)。联合规划与 D41 尚待评审。

**总体判断：** 能用 Bot 的强项是数字员工的产品化、聊天与后台任务分离、岗位职责/方法沉淀及可见性，值得 M18 借鉴；DeepSeek 的强项是多工作并行时的路由、事件、上下文和长期运行机制，值得 M17 借鉴。WillYou 已确定的「通用运行底座＋配置化团队＋动态工作计划＋独立质量门」方向应保留。不能把两者直接组合成现成研发流水线，尤其不能以提示词或模型回复替代宿主强制合同、真实证据、资源和授权约束。

## 2. 能用 Bot：从实际数据结构到运行机制

### 2.1 架构与任务链路

Electron/React 产品界面之下，由 TypeScript harness 管理模型调用、工作工具、状态和任务；本地采用 SQLite（WAL）。它有一个默认主 Bot（`chief`）和若干独立角色 Bot，用户也可以直接与专业 Bot 聊天。角色有各自聊天/内部摘要、职责、记忆、流程、例行任务、Skill、模型/MCP 设置。一次聊天是一个前台对话循环，真正的较长工作另开任务循环。

```text
用户 → 主 Bot 或指定专业 Bot 的聊天
                │ start_task（短受理回执）
                ▼
       后台任务队列（全局名额）
        ├─ 任务 1：独立 transcript / 工具 / coding agent
        ├─ 任务 2：独立 transcript / 工具 / coding agent
        └─ 任务 3：独立 transcript / 工具 / coding agent
                │ 任务结论、过程/活动状态
                ▼
   发起者的聊天及任务面板（必要时聊天 Bot 再派发）
```

源码证据：[BotBrain/Task](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/types.ts#L20-L84)、[聊天 Harness](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/agent.ts#L75-L91)、[任务受理与执行](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/tasks.ts#L49-L150)、[start_task](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/chatTools.ts#L252-L278)。本版不是带依赖 DAG、不可变工件、可配置独立质量门的完整编排引擎。

### 2.2 值得借鉴的实际实现

| 专题 | 能用 Bot 实际做法与证据 | WillYou 借鉴方式 |
| --- | --- | --- |
| 身份、职责与执行模型 | 独立的角色 brain，角色可设聊天/后台任务模型；任务还可指定模型，流程亦可有默认模型。[types.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/types.ts)、[tasks.ts:67–78](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/tasks.ts#L67-L78) | M18 角色、配置、实际执行实例分开；M17 接单时按实际能力核准稳定实例和配置版本，显示目标/实际值而非凭名称路由。聊天/任务不同配置先研究必要性，不增加本期默认模型切换。 |
| Duty（职责与目标） | 使命、目标、可衡量结果、信息来源/时间窗、职责外事项和版本；提出职责变更卡，经用户同意且基线版本仍匹配后方能生效。[shared/duty.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/shared/duty.ts)、[harness/duty.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/duty.ts#L67-L126) | 补强 SOUL/Scope/SOP 的工作目标、边界、可判产出与交接标准。可选岗位成果指标，不硬性引入周期 OKR；版本变更预览差异、授权确认、冻结到实际 Work，现有运行不受无声修改影响。 |
| 从实际反馈沉淀方法 | Flow 数据包含适用情境、顺序步骤、注意事项、可选模型；提示词要求把可复用做法整理并向用户确认，`save_flow` 可按同 ID 整体替换。[Flow 模型](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/shared/flow.ts#L5-L18)、[prompt.ts:164–185](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/prompt.ts#L164-L185) | M18 在复盘中将真实缺陷、纠偏、有效做法整理为 SOP/模板修订候选，给出来源、diff、适用范围和验证建议，由有权人批准新版本；不让 Bot 根据一次对话自动改团队规则。 |
| 聊天与执行分离 | 每 Bot 的聊天排队串行，执行期间到来的输入合在下一轮；后台任务用独立 transcript、独立上下文、全局运行名额。不同 Bot 聊天可独立推进。[agent.ts:216–260](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/agent.ts#L216-L260)、[tasks.ts:161–225](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/tasks.ts#L161-L225) | M17/M18 用户交互和后台 WorkRun 不绑定同一个原生回合；接单立即可见，不依赖父 Agent 挂起等待；复用 M14 成员活动/实际资源约束。只合并展示或待解读事件，不合并掉真实输入、停止、授权或证据。 |
| 可控上下文成本 | 稳定提示区在前、易变部分在后；运行/近期任务信息短摘要；Skill 目录简表，有需要才读原文；长任务结果截取并附 `taskId#seq`，历史可按词/引用分页；可记录模型实测用量和估计。[prompt.ts:124–158](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/prompt.ts#L124-L158)、[historyTools.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/historyTools.ts#L17-L74)、[tasks.ts:307–312](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/tasks.ts#L307-L312)、[context.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/context.ts) | M17 结构化交付摘要、当前合同/成果及证据按权限按需取回；角色的必要指令和当前执行约束仍必须真实可得。D36 仍由原生 Agent 主导自己的压缩；WillYou 负责保续、验证和分层信息供给，不模拟该项目的宿主摘要机制。 |
| 需要用户决定 | `ask_user` 结构化问题卡，结合聊天条目投影未决事项，可忽略；职责修订等有专门确认回执。[chatTools.ts:64](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/chatTools.ts#L64)、[shared/decisions.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/shared/decisions.ts#L59-L90) | M18 在既有 Work 视图聚合「需要你」：问题、原因、选项、影响、来源角色/Work/版本、回答回执。允许已授权角色直接询问，不强制经理转述，也不将任何后续普通聊天默认认定为批准。 |
| 实际运行过程 | 持久化任务起止、`heardAt`（最后活动）、执行器会话/工具过程，呈现任务详情；源码有多种 coding CLI 适配，并用运行中的会话集合防止同 session 同时续接。[taskRecorder.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/taskRecorder.ts)、[codingAgents.ts:86–115](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/codingAgents.ts#L86-L115)、[codingAgentClis.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/codingAgentClis.ts) | 复用 M13/M14，而非替换 Driver；M17 展示最后活动与有效成果推进不同指标，加上配置身份、实际任务、阻塞原因及证据关联，管理成员资源而不只是管理会话。源码适配项不代表本机或各模型已实测可用。 |

### 2.3 不宜直接采用的地方

下列为固定源码路径的实现边界或据此推得的风险，不是已运行复现的缺陷。

1. **Flow 不等于 DAG。** Flow 步骤是提示词文本，执行时模型理解步骤；不适用/无法做的步骤可跳过并说明（[taskSystem](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/prompt.ts#L290-L340)）。任务结论回发发起聊天，由聊天模型决定是否继续派给其它角色。未见用于节点依赖验证、条件质量门和版本失效的独立调度域。WillYou 的 SOP 仍是方法说明，不是执行真相；模型动态提出 Plan，宿主按依赖及当前成果 Gate 推进。
2. **任务完成不等于质量验收。** `tasks.ts:135–149` 正常结束判据着重于执行流程及非空结论，并未对具体业务成果执行独立验收。若仅靠结论文字识别质量，拒绝/未实际完成也可能被上层误认为常规终态。D40 已证明这一点需分别记账；WillYou 原生终态、交付产物、同行评审、自测、独立实测和最终验收是不同事实。
3. **存储不等于可靠交付。** SQLite 有聊天序号、任务及过程等记录（[store.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/store.ts)），但后台等待队列和下一轮输入合并在内存中，结束状态保存后再调用聊天投递，未见该路径统一事务化的持久待投递/消费账；重启将未结束任务登记 interrupted，而非重建其原待执行队列（tasks.ts:49–78、239–254；agent.ts:230–260）。因此应研究状态与待送回执原子登记、恢复校对及幂等消费，不能依赖模型记得上次交接。
4. **配置/历史边界不够满足多团队治理。** 任务受理存模型选择，但实际启动时仍读取当前角色和 Flow；主/角色共享用户事实，历史查询可搜索其他 Bot 对话。未找到运行所依赖全套配置的不可变快照或完整的 Work 级历史授权门。不能照搬全局共享；分项目、团队、Work 和角色私密范围选择上下文，明确权限及来源。
5. **名额、会话互斥并非文件安全。** 全局 task 并发限制、会话 Set 不等价于每稳定成员实例互斥或共享工作区读/写准入。该项目 README 提示其文件/命令能力权限广。不可直接复用为我们的权限边界；保留已确认的实际能力核对、独立产出域、受控归档、真实排空与保守资源调度。Worktree 不是安全沙箱。
6. **模型替补策略与我们的合同不同。** [runModel.ts](https://github.com/zhukunpenglinyutong/nengyong-bot/blob/fa9f913a2f5aa46435e5a491fe7c114b01396c38/harness/runModel.ts#L17-L55) 在指定模型不可达/不存在时可转主模型并记录来源。M17 必须保留原冻结配置、明确故障类别和已授权选择；不能静默替补、把拒绝当普通重试或更换执行器来绕开拒绝。

## 3. DeepSeek Super-agent：工程架构，而非一个更大的模型

### 3.1 官方提出的问题

一个 Agent Session 同时承载用户聊天、所有任务细节及长执行，会产生排队、上下文混杂和频繁人工介入；完全独立的多 Session 又难保持共同决策。Super-agent 的设计希望用户在同时推进多个工作的情况下仍能连续交互，并减少其协调时间，而不是仅追求更多子 Agent。

根据 [官方文章 §2–6](https://www.bilibili.com/opus/1265361021143351318)，归纳为五个工程模块：

| 模块 | 架构含义 | 与 WillYou 的关系 |
| --- | --- | --- |
| Router / Worker | 跨事项路由、对外交流与具体执行分工；Worker 负责单项工作，复杂 Worker 内部可以是团队 | 区分跨 Work 的分流与单个 Work 内的负责人/团队计划。不把全局 Router 直接等同每个研发经理，不要求经理承担每次回执搬运 |
| Event + Subscription | 识别事件来源、业务话题与关联对象；已明确的订阅按规则投递，只让需要理解/新决策的事件进入模型 | M17 任务、成果、审查、用户决策及异常均有稳定身份。已知目标、重复结果、事实状态交宿主处理；新需求、语义不明确和改变计划交有权者 |
| 面向人的异步交互 | 进度、问题和最终结果保持连续，不阻塞用户等待每次执行或副会话切换 | M18 持久 Work 和成员详情承接用户，中间机械状态只更新 View；对用户有实际价值或必须决策的事项才通知 |
| 计算、状态、执行环境解耦 | 对话推理的生命周期不等于持久任务状态或实际机器生命周期 | M17 权威计划、成果和动作回执独立于 Driver Session，复用 M14 实际执行/恢复；无需首期迁移到云端 |
| 独立 Watchdog | 原文提出系统健康与任务实质进展两个观察面 | 本期只研究可解释健康/进展监测、故障分型、暂停/上报和受控恢复；不配置可自行变更角色、权限、模型或系统规则的高权监控 Agent |

### 3.2 官方原型里的可核查工程设计

| 来源 | 核查点 | 借鉴而非复制 |
| --- | --- | --- |
| [001 Domain model](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/001-domain.md) | Source/Trigger/Thread、Eval、Mandate、Ticket、Assignment/Executor、Subscription、Channel；工单身份不等于会话，事件可关联、记录并去重 | M17 沿用 Work/WorkRun/WorkItem/Attempt 及已有 M14 身份，不再复制 Ticket 系统。登记来源、当前合同、目标和事件消费状态；消息相关性不构成授权 |
| [002 Authorization](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/002-authorization.md) | 来源、身份、规则、授予事项及交接权归属被显式建模 | M17 单一任务合同/实际能力/用户授权一致；不可由历史通知、模型推断、新 Prompt 或配置自己生成新增权限 |
| [003 Execution](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/003-execution.md)、[007 Architecture](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/007-architecture.md) | 区分待送达、等待人、执行、后台作业、空闲等；持久效果与投递队列，恢复中断指派、Worker 名额、事实通知与执行动作分开 | 研究 M17 可靠 outbox 与消费回执，受理/真实开始/完成/消费分开；资源名额由原真实执行/排空决定，不因 UI 变更或模型回复提前释放。重启与重试遵守 WillYou 已确认的人工继续和有界规则，不沿用原型自动续跑与重试数 |
| [004 Prompts](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/004-prompts.md)、[005 Panel](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/005-panel.md) | 路由/执行角色的材料与当前事项分开，工作和待回答/审查信息有面板投影 | M17 当前任务必要正文＋简短交付及可召回引用；M18 同一权威账上提供角色、任务、成果与需要决策，不加另一套私有状态 |
| [006 Deployment](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/006-deployment.md) | 公开原型不是强隔离安全边界，执行进程使用操作者的 OS 权限 | 不将其执行权限、外部连接/凭据或工作目录边界直接引进 WillYou；保持实际 Driver/系统保护及用户明示授权 |

以上是官方公开文档中的原型设计，与原文的未来愿景分别看待。特别是持续在线、跨设备、外部 Watchdog 和自主触发功能，不因此被证明适用于 WillYou 或已在公开原型完整实现。

### 3.3 官方初步实验能告诉我们什么

[官方文章 §7.1](https://www.bilibili.com/opus/1265361021143351318) 的试验以合成消息负载（每轮约 300 条、约 20 个工作请求）对比路由方案，每种重复 5 次。实际编码被耗时替身替代。完整双层方案报告的任务完成时间 p50/p95 为 12.4/15.7 分钟；取消直接事件投递后，耗时相近，但路由决定增约 30%，读缓存 token 从 2323 万增到 3177 万（约 37%）。多会话与单会话本身亦有成本/时间取舍。

**推论：** 可靠的已知事件直达和状态投影可能降低经理/路由模型负荷，而不会损失专业执行过程。这不是对软件质量的实验，也不是 WillYou 的预期收益百分比。D40 独立普通补验中，专业实际执行累计 36m06.809s、父协调实际执行累计 81m38.535s（2.26 倍；22 个专业回合、10 次经理接回、23 个父回合），父还承担必要业务判断、人工模拟宿主与实验核证，不能将 81 分钟全部视为可消除成本。原 D40 必要业务验收未执行、原门保持 BLOCKED；普通独立补验 7/7 另账。依据 [D40 问题账 §5.4.1](../../../review/D40_真实团队协作流程观察与优化问题清单_20261206.md)。

## 4. 建议架构：在当前规划上细化两条路径，不增加固定 DAG

### 4.1 先区分 Router、团队负责人和专业成员

```text
用户／已准项目入口
        │ 不可变输入和来源、授权检查
        ▼
M17 宿主：已知归属／版本／权限／规则的事件处理
    ├─ 已知路由：当前 Work/任务/成员；不必每次问模型
    │     ├─ 只记事实、更新 View（没有待判断事项则不唤醒）
    │     └─ 合法交接到下一已准角色（检查依赖、质量门、资源）
    └─ 新需求、归属不确定、需业务判断 → 有权负责人／用户

每个 Work：负责人动态拟定计划（可产生新的 PlanRevision）
    ├─ 专业角色 A → 当前版成果与明确接收方
    ├─ 专业角色 B → 独立复核／自己的任务
    └─ 专业角色 C → 实际执行／收尾
        │ M17 持久任务、成果、回执、条件 Gate、异常与恢复
        │ M13/M14 真实会话／Driver／工作区及能力约束
        ▼
M18：按配置组织团队，计划／任务／成员／成果、需要用户决定
```

**三类责任不要混淆：**

- **跨 Work：** 面对多个同时进行的事项，先以明确 Work/Task/Attempt 归属自动投递；新/有歧义的请求需解释时交负责人或有权用户。将来才考虑独立语义 Router，首期无需新增一个长期运行的模型。
- **Work 内：** 负责人仍是计划、范围、资源选择、变更、异常与交付的决策/管理者；产品经理、架构师、作者、测试等做真正专业工作。研发经理不是每条消息的唯一中转点。产品细节由配置允许的角色直接询问并形成共同有效决定。
- **程序层：** 所有可确定的状态、依赖、版本匹配、质量门规则、原生执行、投递、去重、暂停与恢复由宿主落实。程序不判断普通业务需求应如何设计，也不规定所有行业使用同一种步骤。Team/角色/规则由 M18 配置，实际动态计划由负责人提出。

例：产品提交当前版 PRD，宿主登记工件；若当前计划和团队规则已有相应独立规格复核，则调度真实审核者，无需先让经理抄摘要再派发。审核结果进权威账，只有需要其作实质决定或最终交付确认才唤醒负责人。若出现明确范围变更、冲突或受阻，依赖链暂停并呈现待决策；已经独立取得授权且不依赖阻断事项的普通工作可继续，各自结果不能互代。仍需复核/实测的当前版本 Gate 一项不省。

### 4.2 落到 M17 与 M18 的研发边界

| 优先 | 候选机制 | M17 通用程序 | M18 配置/产品 |
| --- | --- | --- | --- |
| P0 | 两条事件路径、通知与执行分离（O02/O03/O07/O14） | 持久来源、目标与稳定事件身份；直接归属/消费、无动作事实更新、需判断的有限唤醒。任何新动作仍核合同和 Gate | 团队定义合法协作者/规则，用户可见当前事件归属、决定与结果；不要求经理为纯状态做一轮回复 |
| P0 | 可靠交接与有界恢复（O03/O05/O08/O11） | 在现有持久执行体系上核查原子登记、待投递/幂等消费、原键查询、重启校对与迟到事实；确保同意图至多产生一次有效后续动作，而非声称外部操作天然恰好一次 | 受阻/未知/待本人/原生结束等分层展示，提供符合已有权限的继续、停止、确认或局部收尾入口 |
| P0 | 会话、工作、资源分开（O04/O12/O13） | 真实执行身份、实际项目实例/配置准入；统一调度中的资源约束、依赖和正确交接版本 | 角色配置、真实能力/模型与合同前置校验；业务角色可改名/增减、不可造成错路由或降低实际权限门 |
| P0 | 短上下文＋受控引用（O06/O09） | 当前必要输入、版本/证据引用和查询窗口；稳定静态信息与易变状态分层，记录用量及读取来源。原生压缩规则不变 | 可读的角色/成果摘要和来源，按项目、Work、成员范围选择记忆，不把所有私料注入每个角色 |
| P0 | 决策事实与 View（O01/O02/O14） | 有权限的询问、明确决定、关联的任务/当前合同及版本、取消/失效事实；权威投影，不由消息文本推断授权 | 在已定四个栏目中聚合需要用户决定及交付，显示业务问题、影响、原角色及有权答复，而不是新增第五个工作流页面 |
| P1 | 职责模型及方法积累（O01/O06/O13） | 复用版本化 Task 合同、Artifact/Gate；不要实现岗位专属 OKR 调度 | 研究任务目标、适用/禁做范围、交接、可判质量标准；复盘形成 SOP/Scope/Skill 配置修订候选，由权威确认再生效 |
| P1 | 健康与实质进展监测（O05/O07/O11） | 程序观察实际活跃、完成证据、依赖停滞及失败原因；有界、可解释的告警/隔离/恢复，不自动代用户或专业者决定 | 显示最后活动与有效推进、故障诊断和待处理项；授权负责人决定合规后续动作，不引入高权自动纠错 Bot |

P0 为当前架构需要重点验证、在现有功能上细化的机制，不表示必须另建七个新服务或当前已开发完成；P1 先作为调研/产品方案，不自动扩大正式范围。

### 4.3 配置到底应该表达什么

参考 Duty 的收益在于让岗位对真实结果负责，而非让每个 Bot 多一份文件。继续沿用 M18 的 SOUL/Scope/SOP、Skills、运行配置和团队工作规则，明确职责层次：

| 配置层 | 重点 |
| --- | --- |
| SOUL | 身份、基本职业原则、互动风格 |
| Scope/职责 | 为什么需要该岗位、负责什么成果、明确职责外事项、何时交接/升级 |
| SOP/Skill | 适用场景、专业方法、输入、产出、核查与处理异常的方法；需要时真实读正确版本；不是运行状态机 |
| 团队规则 | 哪类成果需何种独立复核、合法协作范围、负责人/有权决策者、允许使用的能力条件 |
| 当前工作合同及运行快照 | 本次真实目标、owner、权限、输入/输出版本、必要 Gate、预算及实际执行配置，按 M17 校验；不从历史文本重新推断 |

例如研发团队可将代码双审作为条件化团队规则，其他合成内容团队配对应文稿独立复核。通用宿主不能硬写某个岗位必须是某模型或每个工作必须经过九人。

**暂不纳入当前首期：** 自动定时/跨平台外部消息触发、无人监督长期在线和主动发起新事项、跨机器执行环境、独立语义 Router/模型 Watchdog、OKR 评分排名、自动改职责/流程、生成小程序/游戏化界面、单独流程画布。D37 首期人工启动及现有授权策略不变；未来需要这些能力时进入需求池，另评权限、隐私、资源、人工接管及验收。不应让扩展功能先于执行可信度。

## 5. D41 如何利用本轮研究

无需因此重新编制一整轮实验。建议在现有 [D41 A–E 计划](../技研/实验计划_D41_20261207.md) 的相应判据中评审以下细化项，不能视作已增加用例、获准运行或取得结果。

| 现有用例/批次 | 建议补充的对照或观察点（候选） | 可判指标/限制 |
| --- | --- | --- |
| A01/A03/A04 | 同一已授权 Work 的当前版成果/回执重复及乱序意外输入；正常事件直达当前接收方，不需要父会话再次理解/派发 | 真实结果一次有效消费、已知状态独立投影、预期无额外协调模型唤醒（仍真实执行适用的专业任务）；错误/无权/不明路由停下核对；新的业务判断不能被直通 |
| A06/A08、B01/B03 | 实际产品问题提交有权用户，批准结果与版本准确；独立审核事实直接推进已准下游；选取一次确需经理判断的分支 | 一次准确问题/答复、有源决定、正确当前版交接；对已准无判断事项不强制经理中转；不省真实评审/权限 |
| C01/C02/C04/C05 | 观察状态登记后、消费前的重启/延迟/重复和未明结果；独立合法分支仍能完成，原被拒及依赖不推进 | 原事实可查，重复不再产生动作、未知不重发、重启遵守用户继续规则；原阻断无虚假成功。确证临时且已终止故障才按原有界规则处理 |
| B04、D04/D05 | 固定模型和验收合同，对比全文重复交接与必要原文＋短摘要/授权引用；再固定信息供给对比父协调搬运与程序核验 | 实际读次数/来源/用量、父与专业回合/实际区间、独立质量、返工和缺项；不得删必要 SOP 或借宿主主动压缩改善指标 |
| D01/D02/D03 | 同一所需身份的多事项、独立受准产出域、最后活动和业务推进分开观察；原生会话结束与真正排空区分 | 实际配置、真实时间区间、权限/资源门、证据和活动事实，不从模拟重叠证明生产并行；与以上优化共同维持原质量和安全约束 |
| E01–E04 | 两种不同团队用同一内核及事件路由；按配置条件选 Gate、在 View 分开实际结果，不在内核写业务角色 | 冻结的内核/机制不改；正确的队列、合法接力、当前版独立证据仍成立；不跨团队误归/串用记忆和结果 |

**效率报告应区分：** 业务决策、纯传递/机器可验证协调、专业实际执行、队列等待、实验额外取证、用户等待；再记录各臂耗时、模型真实/可得用量、唤醒次数、重复读取、返工及实际质量。若实际 M14 能力不足以在 D41 单独评估直达机制，只报告夹具/研究层结论和实际限制，留到正式 App 补验。不要套用 DeepSeek 初步实验的比例作为我们的通过阈值。

## 6. 评审建议

可以在架构层面先明确：**保留一个统一事实和执行内核，减少不必要的模型协调，交互与执行分离，已知事项直接按规则去相应工作，重要决定与独立质量证据仍受治理。** 各角色的使命、方法、使用能力、协作及成果要求由有版的配置表达。这个方向与 D40 已确认的分层及 D37 的核心执行授权相容。

还需要讨论/验证：M17 现有 M14 持久委派究竟能覆盖多少事件直达和原子交付；哪些业务决定必须叫负责人、哪些只需 View；M18 Duty/复盘候选做到何种粒度；在不损失独立质量及授权的情况下，能节省多少实际协调和上下文成本。建议先把这些作为 D41 针对性评审重点，再把确认过的增量归入 M17/M18 唯一的正式需求、技研、用例与原型；无须重新发明编排体系。

本轮仅静态调研与文档整理：未改动产品程序、角色配置、原型、正式用例和 D41 基线；未运行 D41、未安装或测试两外部项目。
