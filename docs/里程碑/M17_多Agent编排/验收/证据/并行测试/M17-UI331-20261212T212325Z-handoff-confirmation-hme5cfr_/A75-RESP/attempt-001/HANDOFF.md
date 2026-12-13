# M17-UI331 · A026 独立验真

## 第三步

- DEV08 原两条 Vitest JSON 和日志均与原声明 SHA 一致。原 M14 用例实际创建本地四个子任务，在同一已启动 child 上请求再委派，得到原拒绝，子任务总数保持 0。另有绑定原作者 child 的集成测试，实际生产计划服务拒该 child 改图。原用例正式账第三步为受控 I 通过，其中原生模型角色由夹具提供。DEV96 的实际两子和设计记录可解释兼容路径，未增加一次真实 child 拒绝。
- A75 UI323 的同名 M14 受控用例真实通过。三项 A026 现行直接交接回归在首次 local 执行均通过。首次批次的其余 17 项失败与独立 local17 重跑的 17 项全名一一匹配。该重跑对三项 A026 记 skipped。现行 A75 文件 SHA 与该批冻结输入一致。
- A75 的提交和应用计划入口均先解析真实角色，随后检查冻结负责人。活动作者 child 在写入计划历史、节点或 Run 前拒绝。普通 M14 child 没有创建新下级的模型工具，宿主服务单独拒绝它的普通新委派。未从受控 I 推断 A75 实包的原作者确实发起过违规调用。
- 如果需要同包直接补原子行证据，只应用本目录的 `a026-plan-authority.test.patch` 到新的私有 A75 源快照。单 worker 运行 `plan-service.test.ts -t 'A026: active bound author cannot submit or apply'`。补丁先让同 Work 原 L 产生合法候选，再比较同一活动作者 child 两次被拒绝前后的十二张实际 SQLite 表，最后让 L 真正应用同一候选作正例。补丁仅通过 TypeScript 语法核对。

## 真实交接收据

| 原步骤 | 应核原件 |
| --- | --- |
| A 向指定 B、C 说明当版交接 | 两条宿主 `member-handoff-proposed` 的唯一原键、摘要、A 的稳定成员与执行绑定、原 Task/Run/Turn/Attempt、真实权限前核回执和实际提交的当前版本。两条目标分别是冻结图上实际 B 与 C（节点、成员版本和合同摘要），同一精确成果及有权段落。提案自身不得创建下级或接纳目标尝试。自然回合只用于验证真实行为，群 @ 文案本身不构成提案或派发。 |
| B 独审后，宿主把当前版交给 C | B 和 C 各自的 `member-handoff-linked` 原 proposalId/intentDigest、attemptId/handoffId，宿主交接单与 `handoff-prepared` 核同原内容、版本和输入摘要。通过接收方 Task/Run/Turn 的 `managed_context.receipt` 证明其实际读取同原交接及 `artifact:<A.versionId>` 全文。B 独审目标 versionId/digest 和独立实例吻合，技术和业务证据齐且终态排空后，C 才可开始实际使用该当前版。只收到一份候选或仅注册预留都不足以验证消费。 |
| 责任分工 | A 提案者从 `intent.source` 取证。原物理派发者从 `bot_execution_attempts.source_actor_id/source_task_id/source_run_id/source_turn_id`、宿主派发意图、`agent_delegations` 父子及物理回执核对。B 若自动，由 `host-review-registered` 和真实 `native-dispatch-intent` 证明宿主发行，L 只作原合法来源，不能记录为 L 当时主动派发。实际接收者取 `member_id/agent_task_id/agent_run_id/agent_turn_id`，独审者取同版 `bot_review_receipts`。 |
| 谁派活谁确认 | 先拆开原用户需求确认、受理唯一性、独立专业评审、宿主原 terminal result 消费与派发者对合同完成的实际结论。只收到 `native-terminal-verified` 或自动 `actual-result-consumed`（`consumer.kind=attempt-terminal`）证明宿主生命周期，不能从中推断 L 确认合同。在 L 负责派发时，核对应的原结果通知或当前真实结果读取、该同一 L 原回合对准确节点及版本的事实判断。若有 `work-delivery-requested` 与 `work-delivery-verified`，还核同一 L 原绑定、原回合和范围摘要，只有原交付内容确实关联该合同才能纳入该点。 |

A 直接提案给 B 和集成作者 I、I 亲自领取并整合 A 的同版成果，可证 A→B 与 A→I 两条直接边。后作者 C 领取 I 的集成产物，可证 I→C 和 A→I→C 的传递关系。若正式记录将后作者定义为 C，此链仍缺 A 直接向该 C 说明并让 C 获取 A 的当版引用。只有按同一冻结 Work 中专业职责、当版实际消费、实际确认审定 I 对应原 C，才可用 A→I 覆盖 C 行为，不能用岗位名字或拓扑位置代换。完整 F1 仍按原两个项目、角色和已批准执行器核对。

本组未访问 IES326 在途或闭库，不计算新的正式用例通过。
