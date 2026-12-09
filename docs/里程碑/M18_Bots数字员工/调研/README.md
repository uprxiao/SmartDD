# M18 调研（2026-12-03 D07）

## 场景
- 研发经理可以调用完整需求研发、普通质量评审等已绑定流程；一个测试/文档 Bot 可以引用同一质量评审工作流，也可绑定不同领域工作流/团队。无需永久实例化每个 Worker。
- 普通用户用官方模板，专业用户空白配置或借 AI 草稿，模板不能带真实授权、账户或私人记忆。
- 目前产品 M14 执行、M13 能力、M16 定时已存在；M17 是先交付的业务编排基础。Bots 单独永久身份/项目范围/记忆与编排 Run 不等价。

## 参考行为与出处

沿用前期 [F40 讨论](../../../F40_Bots数字员工.md)、[M17 Orca 调研](../../M17_多Agent编排/调研/README.md) 与 [内置 Skills 来源](../../../F39_F40_内置Skills与研究来源.md)。本轮独立实际源审计固定 Orca Git 1a23c997a27（本地 HEAD 已变化，按确切提交只读 git show；不复制 UI 或运行时），核其模板/记录 schema、Home、模板创建、preamble、包应用、Group 等。参考概念：模板与实例分离、身份和长期记忆分开、工具引用、配置前置、Items/真实状态。WillYou 用自身界面与实际 M17/M14 协议，拒绝把 Orca runner 当产品引擎。

实际源定位：M14 AgentTaskService、AgentStore/RunService、M13 CapabilityRegistry/SkillProjection、M16 ScheduleStore/Service、现有 DB migration/maintenance gate。详见 [独立源码行段及文件哈希](../验收/证据/并行测试/M18-T01-20261203T045357Z-ext/bot-contract/source-audit.json) 与 [T0.1](../技研/技术方案.md)。

## 取舍

推荐共享 WorkflowRevision/Team 引用；拒绝复制每个 Bot 内的工作图、Skill 包或模型账号。Bot 专属的只有身份、协调配置、批准的项目/能力、关联和会话/记忆；运行查询与实际审批唯一归宿主。暂不把多个 Bot 群组、外部消息触发、任意插件、跨机模板迁移作为本轮正式首期能力。AI 辅助创建建议和长期记忆真实存储策略仍待确认，当前实际验证范围见 [技术实验](../技研/前置实验与结果_20261203.md)。


## 2026-12-03 D08 续谈：群、成员头像及真实 Worker 详情参考

用户截图标注项目名称右侧的团队头像入口，不在项目下占普通会话行；希望群内直接看到成员执行及点开详情，B/C 与现有任务体验一致。实际重新静态检查本地 Orca 固定提交 `3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e` 及 [Bots 官方文档](https://orca.dev/docs/bots)、[Orchestration 官方文档](https://orca.dev/docs/cli/orchestration)；不是 Orca 实机 UI 验收。

| 实际源码定位 | 可证事实/边界 |
| --- | --- |
| [BotGroupFaceCluster](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupFaceCluster.tsx)、[BotGroupRow](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupRow.tsx) | 群侧栏头像组合与成员、群状态及打开入口，Orca 的位置为 Bots 栏；WillYou 项目行位置由用户指定，不照搬其界面。 |
| [BotGroupChat](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupChat.tsx)、[BotGroupSessionReader](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupSessionReader.tsx)、[BotGroupTurn](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupTurn.tsx) | 群读取多个真实成员会话；按具体 turn 投影真实消息、排队/执行/拒绝/未知、工具/子 Agent 行；支持在群回合内打开子 Agent scope，不是仅展示最终回复。 |
| [ChatWorkersActivity](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/ChatWorkersActivity.tsx)、[WorkerActivityRow](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/WorkerActivityRow.tsx)、[BotGroupItemsPanel](https://github.com/stablyai/orca/blob/3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e/src/renderer/src/components/bots/BotGroupItemsPanel.tsx) | Worker 活动/状态/工作区可查，点击可打开实际 Worker，群右栏可聚合事项；未证实 Orca 的群成员/Worker 一律在固定右侧抽屉显示，WillYou 右侧详情是本次产品候选。 |

WillYou 可复用现有 M14 `src/renderer/features/agent-tasks/agent-relations.tsx` 单 Agent/委派入口及任务/子任务关系、原型 `M14TaskArea.jsx` 的活动行、队列、实际子任务会话导航思路；项目行真实实现位置 `src/renderer/lib/layout/sidebar-projects.tsx`。依据 [M17 R24/R27 与 Q01/Q02](../../M17_多Agent编排/需求.md) 继续设计统一呈现，不新造第二套会话状态。未改生产/原型。

## 2026-12-07 能用 Bot 与 DeepSeek Super-agent

[联合架构对照](../../M17_多Agent编排/调研/NengyongBot与DeepSeek_Super-agent架构对照_20261207.md) 中的岗位职责、SOP 修订候选、独立聊天与任务、需要用户决定及真实工作状态，是 M18 配置和 View 的参考输入。调研非开发或变更授权；不因此引入自动 OKR、固定 Flow、全局共享记忆或替换现有 Driver。
