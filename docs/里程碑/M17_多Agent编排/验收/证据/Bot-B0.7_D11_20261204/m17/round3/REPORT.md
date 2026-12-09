# D11 Bot B0.7 同名复核成员修复复验
- 原始缺陷（round2）：重复添加同模板，两个“架构师 · Claude Opus（示例）”选项可见标签完全一致，底层 value 不同，无法明确选择具体实例。原证据：../round2/09c-reviewer-labels-duplicates.png、../round2/results.json。
- 最小真实 UI 复验：在隔离上下文添加第二位架构师 → 编辑研发 Codex 的项目工作规范 → 核对两个相同名称模型的候选实际标签及 value → 指定第二位 → 保存 → 查看团队工作规则 → 重新打开同一成员。
- 实际：`架构师 · 实例 rchitect · Claude Opus（示例）` 对应 team-will-def-member-architect；`架构师 · 实例 b3acc0f4 · Claude Opus（示例）` 对应 team-will-def-member-architect-instance-b3acc0f4，两个可见标签互异且分别对应值的最后8位。指定第二位后，SOP 链路和工作规则均显示其唯一尾缀；重复名生产者也显示实例尾缀；重新打开保存的项目成员仍绑定同一实例 ID。
- PASS 1/1，0 pageerror。测试前后以及当前 12 源哈希一致（results.json）。相比 round2 只有 ProjectTeamPreview.jsx 与 M17OrchestrationPreview.jsx 哈希变化；此配置回归的业务模型源未变、唯一名照原标签显示，round2 的常规四组合同仍适用。
- 证据：01-duplicate-options-distinct.png、02-selected-specific-bot.png、03-policy-specific-bot.png、04-reopened-specific-bot.png，以及 test.cjs / results.log / results.json。
- 层级：合成浏览器原型验证。无真实 Agent 调用，未修改共享源码。
