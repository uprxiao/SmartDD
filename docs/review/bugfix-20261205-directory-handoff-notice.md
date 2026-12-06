# 2026-12-05 会话中的蓝色「提示」定位

## 已证实事实

用户截图 23:04（Asia/Singapore）所框出的蓝色「提示」不是模型错误。对当前任务的日常 SQLite **只读**查询，2026-12-05 22:58–23:06 共发现 10 条 `system_notice` / `directoryHandoff`；均无 title、无所属回合，均有 65 字的 detail。截图中的连续条目与该类记录时间、序号一致。未读取或归档私人对话正文，未修改日常 DB。

## 调用链及根因

- `src/main/core/agent/delegation-service.ts` 的 `beforeDispatch`：重新取得目录写入资格后，记录上次写入者的工作区交接说明；实际交接内容另由 `dispatchContext` 提供给 Agent。该说明是安全目录调度的一部分，并非错误或新真人授权。
- `src/renderer/features/agent-tasks/agent-timeline.ts` 的 `runDiagnostics`：尚未把该确切 code 分类为运行诊断，故条目出现在聊天中。
- `src/renderer/features/agent-tasks/agent-task-view.tsx` 的 `system_notice` 渲染：缺少专用标题，使用兜底「提示」，因此用户看到反复出现的蓝色信息行；展开有实际内容。父任务逐项接收积压结果、重新取得写入资格时发生多次，不是子任务自行重复运行的证明。

## 建议

仅将 `directoryHandoff` 移至运行诊断，标题显示「目录交接」，保留原详情、日志和原生交接行为。不要全局隐藏 system_notice、真实错误、需要用户处理的警告或安全恢复提示。此项目前仅定位及提出建议，等待用户确认展示修改。

23:31 复核：主任务 accepted/dispatching/started 队列为空，子任务 delivery_state 汇总为 delivered 10、failed 1（原失败保持），B17 的 `turn.requeued_after_handoff_recovery` 审计事件 2 条。故该截图的目录交接提示不能解释为新的恢复失败，也不能把旧失败子任务误标成功。


## 实施决定

用户继续追问两项是否都已修改（2026-12-05），确认将此项与 B18 一并修改。B19 采用上述建议，常规目录交接进入运行诊断；明确异常不隐藏，两个 B17 恢复事件添加具体标题，未改派发或数据持久化。验收另见 M14 B19 证据。

已通过 B19 与 B18 合并的 392 项范围回归、44 项真实候选 App 断言、类型检查与成包自检。诊断历史与原详情可见，旧蓝色目录交接提示不再出现在聊天。待用户确认装机。
