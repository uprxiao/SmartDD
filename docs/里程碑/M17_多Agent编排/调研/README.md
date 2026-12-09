# M17 前期调研（R0.1）

## 已核实的源码事实

| 来源与版本 | 核心事实与可复用性 | 证据路径 |
| --- | --- | --- |
| SmartDD `0fb65a2cd` | 三个统一执行器；持久委派、目标 revision、结果回传、父任务唤醒、Worktree、共享写入协调与恢复；子任务不可再次原生委派；现有 tasks 是会话而非研发任务 | `src/main/core/agent/{registry,driver,agent-run-service,agent-task-service,agent-store,delegation-service,git-workspaces,directory-queue,handoff}.ts`；`drizzle/0037_agent_workspace.sql` |
| SmartDD `0fb65a2cd` | Skill 管理/投射以项目及执行器为主，已有运行快照；定时任务有独立 occurrence 与状态 | `src/main/core/capabilities/{capability-registry,skill-projection,skill-adapters}.ts`、`src/shared/agent-run-state.ts`、`src/main/core/schedules/` |
| Orca `1a23c997a27` | Bot 与 Orchestration 独立；DAG Task、Dispatch、Run、Decision Gate、消息和 Worker 生命周期独立；Coordinator 的一个实现需要预先创建任务，并不是自动分解的现成实现 | 外部 `orca/src/main/runtime/orchestration/db/orchestration-records.ts`、`coordinator/coordinator.ts`、`db/tasks/task-store.ts`、`db/decision-gates/decision-gate-store.ts` |
| Matt Pocock `fe3b143` | Grilling、共享领域术语/ADR、Spec、纵向 tickets、独立评审与 retro；实现编排思想可借鉴但不夺宿主调度权 | 外部 `mattpocock-skills/skills/engineering/{ask-matt,to-spec,to-tickets,implement-spec,code-review,retro}/SKILL.md` |
| PStack（本机镜像） | 按任务类型 Playbook，角色模型策略、项目验证及证据、跨模型评审；官方上游未另行下载核验 | `~/.codex/skills/pstack-backnotprop/skills/` |
| Damian、Spec Kit、Shipit | 文章中的工程治理、结构化产物和自治流程建议；尚未逐个拉取并核对最新源码 | [共享研究来源](../../../F39_F40_内置Skills与研究来源.md) |

以上为前期静态审阅，不代表已执行验证。现有 M14/M16 结果与范围以各阶段自己的入口为准。

## 进一步专项

1. 查明实际宿主调度的可复用边界，如何从宿主安全发起 Worker 且不把历史消息当授权。
2. 核对模型可用性/Skill 投射粒度、运行期间版本变更与恢复；编排需要一套自己的模板修订和结果追溯。
3. 核对真实禅道项目只读与允许写入 API/CLI 契约，实际身份状态与幂等，必要时使用隔离测试数据；目前只读，未执行写入。
4. 拉取或核验尚未核验的项目与所选 Skill 许可证、依赖、版本。需与 R12 清单对应。
5. 比较流程模板表单和自由画布在 MVP 维护成本/可测试性上的取舍。

## 2026-12-02 Orca 原型方向核对

依据用户原型参考 Orca 的意见，直接核对本地 `~/hx/3.GitHubProject/orca` 的固定提交 `1a23c997a27`，查看 README 演示海报实际内容与 renderer 源码（不是运行 Orca 实机验收）。

| Orca 已见界面／行为 | 参考依据（该仓库相对路径） | M17／M18 借鉴 |
| --- | --- | --- |
| 任务主会话为中心；Worker 在项目/工作区树中可见，每个 Worker 的结果回传主会话 | `docs/assets/readme-features/orchestration.poster.jpg`、`src/renderer/src/components/native-chat/tools/tasks/dock/NativeChatWorkerDockFrame.tsx`、`src/renderer/src/components/bots/ChatWorkersActivity.tsx` | M17 主调度时间线、运行/Worker 树与工作状态，不要求用户频繁切换会话 |
| Worker 活动可查、可打开具体任务，存在等待审批/停止等实际交互 | `src/renderer/src/components/bots/WorkerActivityRow.tsx`、`src/renderer/src/components/native-chat/worker-approvals/NativeChatWorkerApprovals.tsx` | M17 任务面板中区分运行、待决策、完成、等待依赖；节点详情保留下一步和证据 |
| Bot 的工作对象、交付、待决策聚合在 Home/Items，聊天与 Worker 一起可查 | `docs/assets/readme-features/bots.poster.jpg`、`src/main/bots/bot-items-store.ts`、`src/renderer/src/components/bots/BotChatsPanel.tsx` | M18 参考身份、Home Chat、Items 与协作入口；M17 借鉴独立关卡与证据、将决策呈现在运行界面 |
| Bots 模板库为类别/搜索列表 + 详情 + 使用模板，展示携带能力、配置与接入事项 | `src/renderer/src/components/bots/templates/{BotTemplatesDialog,BotTemplateDetail,BotTemplateComesWith}.tsx`、`src/renderer/src/components/bots/NewBotDialog.tsx` | M18 优先参考真实 Bot 模板流程；M17 可借用挑选模板再配置的交互范式，不能声称 Orca 已有标准研发工作流模板编辑器 |

当前选择是借鉴 Orca 的**信息架构、状态与操作方式**，采用 WillYou 自身标识、颜色、标准模板及质量关卡，保留原有 M14 动态任务区。不会原样复制 Orca 界面或引入其头像等素材；不因 UI 参考而复刻其全部产品。关于首期工作流配置深度及禅道写入的 D01/D02 仍待确认。


## 2026-12-02 用户反馈后二次核对：Orca 实际如何操作

固定本地提交 `1a23c997a27`，用户截图的设置页与如下静态源码相符：

- `src/renderer/src/components/settings/orchestration/OrchestrationPane.tsx`：安装/重检编排 Skill 的 Agent 覆盖、Worker 嵌套深度、完成自动关闭、协调者是否可审批 Worker。截图的 12 个指支持的 Agent Skill 安装覆盖，不表示拥有 12 个可用模型或订阅。
- `src/renderer/src/components/orchestration/setup/{orchestration-usage-examples.ts,SkillUsageExamplesSection.tsx,SkillUsageExampleDialog.tsx}`：任务交接、跨工作树交接、按阶段执行、并行、拆小 PR 五张示例卡；点击仅打开说明和复制提示词弹窗，不创建持久化工作流，也不是直接启动 Worker 的控制台。
- `skill-guides/orchestration.md` 与 `src/shared/rpc-contract/orchestration/orchestration-worker-start-params.ts`：实际在主任务会话请求协调 Agent（如让其使用编排 Skill）调度 Worker。agent/model/effort 是运行参数；默认优先使用合适的已接入 Agent，明确模型才选择；不可用会有 readiness 错误，不存在设置页里一套写死的团队模型。
- WillYou M14 已有宿主委派（`wy_targets` 提供本机可用配置及模型，`wy_delegate` 校验 revision 和可用模型）。继续沿用主会话动态委派，不照搬 Orca 的深度；另新增 WillYou 的可复用工作流、团队/成员/角色配置。Orca 无上述标准化模板、团队映射设计器的对应实证，不将 WillYou 扩展误称 Orca 原功能。

P0.3 用“基础设置（借鉴操作概念）＋团队与成员（本机能力配置）＋工作流（角色需求/步骤定义）＋运行记录”区分两种编排。这是 WillYou 自有功能概念，使用独立视觉和合成验证；无真实 Orca 运行或技能/账号安装。

## 2026-12-02 P0.4 复核及产品决定

经 Gemini 与 Codex 再对照本地 Orca `1a23c997a27` 和 WillYou `0fb65a2cd`：Orca 的 Agent CLI 动态创建 Task 与宿主 Coordinator 消费现有就绪任务是不同路径，后者不自动为所有任务开独立 Worktree；`parent_id` 不是自动汇合规则。Orca 有人工决策门，但 Worker 成功回执不等同于报告中的业务检查通过。M14/M13 真实共享资源、工作区及 Skill 投射边界仍须专项验证，不能将静态复用建议写作已实现。证据与具体问题见 [Codex 独立复核](../../../review/review-20261202-1753.md)。

用户随后确认按复核建议推进并落盘至需求和原型。该候选方案的现行产品规则已归并至 [R0.3](../需求.md)；旧双模型收口稿保留为讨论依据，不再作为单独的规则源。此次仅原型与研发前资料，不是生产开发授权。

## 2026-12-03 D06 官方专业研发工作流

根据用户指定的 Codex 研发 Skills 讨论，完成 Matt Pocock + PStack 官方候选来源、调用限制、互补方法搭配、接力产物及质量验证路径研究。见 [专门调研](研发Skills组合与接力调研_20261203.md)，现行规则唯一维护在 [R0.5](../需求.md)，真实实验与限制见 [第十四轮](../技研/前置实验与结果_第十四轮_20261203.md)。M18 后续复用，不另建工作流。

## 2026-12-03 D07 通用扩展性

通过实际冻结 P0.6 与修正 P0.7 的独立配置/状态机前置对照验证，不按业务名称派发。结果见 [第十五轮](../技研/前置实验与结果_第十五轮_20261203.md)。M17 R20 为明确要求；正式 M18 作为上层应用，详见 [M18 调研](../../M18_Bots数字员工/调研/README.md)。

## 2026-12-07 能用 Bot 与 DeepSeek Super-agent

[联合架构对照及 D41 借鉴建议](NengyongBot与DeepSeek_Super-agent架构对照_20261207.md)：核对能用 Bot 固定版本源码、DeepSeek Harness 官方文章和原型设计文档，区分职责配置、路由/事件、可靠交付、上下文及用户交互能力，提出与现有 M17/M18 分层相容的候选改进。外部项目未运行，建议待评审；未改变正式规则或 D41 计划。
