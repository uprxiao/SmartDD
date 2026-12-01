# Bot 小组设计草图（参考稿，非需求）

来源：fork 雷达 [2026-11-30 日报](日报/2026-11-30.md) 的综合推断，参考了 multica、claude-all-in-one、craft-anything、linger、cindy、Pojun、cursor `orchestrate`、Paseo `539f4af00`，以及 Orca、T3 的四项目分析。正式立项要先登记需求池，再按 M 阶段流程写需求，本文不作为需求依据。

## 1. 核心原则

1. **阶段由宿主状态机推进，不由 Lead 模型记忆。** 理由：长时间运行的 Agent 循环会漂移（cursor `orchestrate`）。
2. **验证由宿主执行，不信模型自述。** 测试和构建的命令由宿主跑，结果分三态：已验证、未验证、无法验证（craft-anything、claude-all-in-one）。
3. **只有主任务向用户提问。** 子角色把问题写进报告的 `Pending questions`，并注明原因（Linger、claude-all-in-one；与 M14 的“子任务问题回送父任务”一致）。
4. **“完成”和“质量裁决”分成两个字段。** 达不到证据门槛，不能宣称完成（Cindy、Pojun）。

## 2. 角色文件

```markdown
---
id: reviewer
profile: <wy_targets 的 profileId>   # 每个角色或阶段可以换模型
access: read                          # read | write
workspace: shared                     # shared | worktree
max_attempts: 3
inputs: [design.md, diff]
outputs: [review.md]                  # 产物契约，宿主检查是否存在
may_hand_to: [developer, pm]          # 允许交接的对象，宿主校验
---
（角色指令正文）
```

另配一个 `team.md`，写明协作模式（pattern）、目标（goal）、编排者（orchestrator），以及每个角色的 `Receive from` 和 `Report to`。发布时由宿主校验：引用的角色存在、名字不重复、拓扑能闭合。

## 3. 流水线

```
调研(PM) → 设计(架构) →【闸1：人工选单】→ 开发 → 测试(宿主执行) → 评审(只读、多视角) → 构建(宿主执行) →【闸2：合并或发布前的人工选单】
                              ↑______________ 评审出现 Blocker 时，宿主自动派返工 ______________|
```

- 每个阶段开工前做**确定性预检**：上游产物是否存在；签字时的指纹是否一致，签字后被改就重新开闸；重试次数是否超限，默认 5 次，超限时给出“跳过、调大上限、重置”三条出路。
- **评审发现**只有三档：Blocker、Major、Minor。每条必须带 `file:line`、失败场景和最小修复。
- **防空转**有四条：
  - 阶段重试上限。
  - 传球上限：同一成员 3 轮、每天 20 次。
  - 工作区指纹不变即判定为没有进展。
  - 连续 N 轮没有新产物就收手。
- **人工闸做成选单**（编号选项加理由）。没有回答、取消、超时都不算同意。只接受第一个答案（Orca `d9348ff5290`）。

## 4. 交接产物

目录 `.will/team/<run>/`（命名待定）包括以下文件：

| 文件 | 内容 |
| --- | --- |
| `state.md` | 阶段表 |
| `ledger.jsonl` | 追加式账本：每次尝试、结果、产物指纹、人工批准 |
| `intake.md` | 需求输入 |
| `design.md` | 设计，带指纹 |
| `DESIGN.md` | 前端设计系统，参考 stitch 的约定 |
| `implementation-notes.md` | 开发说明 |
| `review.md` | 评审发现 |
| `pending.md` | 待人决策的问题 |
| `unknowns.md` | 未知项登记簿 |

每次派单附带 `handoff_note`（multica）。

## 5. 与现有 M14 能力的关系

- 每个阶段对应一次 `wy_delegate`：角色正文、`handoff_note` 和上游产物路径拼成 `instructions`；`profileId`、`access`、`workspaceMode` 取自角色文件。
- `wy_observe` 取结果，`wy_send` 打回返工，`wy_cancel` 暂停（取消即暂停，保留文件和会话）。
- `wy_delegate` 本身基本不改，只新增上层调度。基座需要先补这几个小缺口：子任务终态通知、被动进度、无人值守时自动拒绝审批、消息投递语义（queue、steer、interrupt）。

## 6. 建议的分期

| 期 | 内容 |
| --- | --- |
| 1 | 补基座的小缺口，加上角色文件和固定流水线（开发 → 测试 → 评审 → 返工），只在一个 Git 项目上跑通 |
| 2 | 加调研和设计阶段、两道人工闸、账本与预检、`DESIGN.md`，以及前端多宽度截图闸门 |
| 3 | 定时或 Webhook 触发（F37）、并发池、长期身份与记忆，以及“只写反复出现的纠正”式的记忆整理 |

## 7. 许可证

- 可以借鉴代码（保留版权声明）：cindy（Apache-2.0）、craft-anything（MIT 或 Apache-2.0）、cursor 各子插件（MIT）、taste-skill 和 mattpocock/skills（MIT）、stitch-skills（Apache-2.0）。
- 只能借鉴设计：multica 和 linger（禁止托管或嵌入，并限制修改署名）、Pojun（AGPL-3.0）、claude-all-in-one（没有许可证）。
