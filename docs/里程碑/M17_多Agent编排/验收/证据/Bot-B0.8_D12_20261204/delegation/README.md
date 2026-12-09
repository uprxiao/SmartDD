# D12 / M14 实际宿主委派复用与 D11 Bot 审核接力缺项

- 时间 2026-12-04 11:37–11:40 UTC+8，macOS arm64，feature/0.1.8，HEAD ae18e0007ae7474ff4484d89aabf754c021f0f9c。依据 M17 R0.11（R03–09/R19/R28–30）、M18 R0.6（BOT-17/21/25–27）。
- 非正式开发，不改共享生产代码 / 索引 / 需求 / 原型，不访问日常数据库、配置、项目或模型。运行 Electron bundled Node/Vitest、真实当前 M14 服务、真实 bundled SQLite migrations、私有 HOME/TMP/cache；native driver 是可控替身。已有 GitWorkspaces 测试运行真实本地隔离 Git，安装仅本地 fixture 无网络。
- 源文件 SHA：source-sha256.txt，环境/原始命令 run-metadata.txt。参考正式要求和既有第十六轮前置技研（真实 native 模型已有普通文档正/反评、不同独立线程、候选 Gate 和 SQLite；非 D11 真实绑定）。本次不调用外部模型、不重跑旧无法证明且已不要求的不同模型/effort 双轴。

## 1. 真实生产代码回归

实际运行 node scripts/run-tests.mjs src/main/core/agent/{delegation-service,agent-task-service,agent-run-service,git-workspaces,directory-queue,capabilities-permissions}.test.ts --reporter=default --reporter=json --outputFile=…

| 文件 | 通过 / 跳过 | 与当前候选关系 |
| --- | --- | --- |
| delegation-service | 44 / 1 | A19/20/24/25/26/27/28/31/32/33/59/66/67/68/70/74、P1；持久收据、异步委派、排空/FIFO、权限变化、子任务不再委派、原会话返工与同目录/worktree 收口、通知；P3 长队列 61s 实际计时专项是条件跳过，本轮未执行。 |
| agent-task-service | 129 / 0 | AgentTask/owner/binding、按原键接受输入、来源、当前/历史投影、内容分段、停止/未知/恢复等现有接口；native SDK/真实模型不是本组证明范围。 |
| agent-run-service | 30 / 0 | native 事件来源、代次及运行身份、关闭/未知/收据、待请求、timeline。 |
| git-workspaces | 6 / 0 | 真 Git 工作树、原分支不污染、HEAD 基线及验合入、离线 fixture。 |
| directory-queue | 3 / 0 | 真 SQLite FIFO、物理目录同一/重叠、释放需证据、可信读并行。 |
| capabilities-permissions | 8 / 0 | 现有模型/驱动 capability 与许可档位保真；不证明全部执行器的强制只读。 |

**两次均 6/6 文件、220/221（1 条条件跳过）且 0 失败，后次 shell exit 0。** 第一轮原日志和 JSON 保留（run.log / results.json）：外层 zsh 用保留变量 status 接收退出码而 wrapper exit 1，Vitest 本身报告 220 passed / 1 skipped；不把 wrapper 失败改写成 0。第二轮独立私有 HOME/TMP 复跑（rerun.sh / rerun/run.log / rerun/results.json / rerun/status.txt）真实退出 0，不累加覆盖数。

## 2. A/B 独立会话、负责人中转与缺门禁定向 probe

隔离 test runner（probe/command.sh，fixture 复用当前 delegation-service.test.ts 的私有驱动/数据库；root 为当前源码，测试临时文件不加入生产目录）。真实 DelegationService / AgentTaskService / AgentRunService / AgentStore（SQLite migrations，in-memory）运行；无 M18/工作流引擎、无真实 model/driver 调用。实际 1/1，exit 0：

1. 相同 profile/model（fixture test），根任务分别实际创建 A 与 B 两个兄弟任务。独立 childTaskId、native ID 不同；B 的工具无 wy_delegate 且不能观察同级 A 的直接结果（验证边界，不扩大访问）。
2. A 首轮产出 V1，根任务收到真实 host result notification，创建 B。B 返回明确文本「FAIL: V1 must be revised」，当前宿主结果实际仍是 status=completed，证明 M14 的 completed 是原生回合完成/通知，不是业务通过。
3. 根任务用真实 wy_send 返工 A、同一 requestKey 重试保留一个 attempt；A 第 2 轮继续原 native session，返回 V2。
4. 根任务再次发 B 独立复核 V2，同一 B native session；B 返回「PASS: V2」。B 的 host result 仍是 completed 文本。实际 A/B 各 resultRevision=2，各有两个不同 attempt 并保存 notified_at；子任务总数始终 2。
5. 同一 delegate request key 换 title/instructions → 返回旧 receipt，没有新 task。M14 去重可复用，不能宣传已对同键异意图做 digest conflict 校验。这是合同差异，不是原有接口错误。
6. 这轮通过的是传输原语与已验证的缺门禁边界，不是 Bot 自主交付；负责人/模型 decision 在此由确定性测试驱动模拟，现行生产尚无结构化 B verdict 与成果版本自动回路。

probe/run.log 含真实观察 JSON（匿名 fixture ID 与 4 个 attempt，明确 first FAIL/second PASS 两者 completed）；probe/results.json / probe/status.txt。原始失败 probe/red1/：读取真实 rangeOf 返回时测试误用 body.text（真实字段 body.chunk，在 agent-task-service.ts:126–135），导致 JSON.parse(undefined)；只修测试读取字段，期望/生产代码不改，重新运行通过。

## 3. 复用与必须补齐

| 当前源与既有行为 | 可复用 | 不能宣称已实现 / 必须补齐 |
| --- | --- | --- |
| delegation-service.ts:226–302, 375–426, 635–672, 722–746；drizzle/0037_agent_workspace.sql:191–222 | 根任务直接委派、冻结 profile revision、创建独立子任务、持久收据/attempt、父任务对子任务再发与收结果。 | 当前子任务不能委派、不能直接操作兄弟；Bot A→B 应由宿主在同一负责人 Work 内映射为团队成员独立会话与有限一次协作边界，非 A 的递归子孙任务。根负责人无需每轮手传，宿主以结构化合同触发 B 与返工 A。不要修改普通委派旧规则。 |
| agent-task-service.ts:223–248，agent-store.ts:421–439；drizzle/0037_agent_workspace.sql:18–34/110–126 | 真实 task/turn/run/binding 身份、sourceKind host 输入非真人授权、事件/回执、同 taskId/clientInputId 幂等。 | 没有 Work/Plan/Team/Bot 实例、冻结模板/实例版本、当前 artifact digest、判定者实例 ID、审核输入输出合同；同键异摘要必须在新业务层拒绝冲突；SQLite 新候选须与 M14 turn 接受同事务或至少有 recoverable receipt/no re-dispatch。 |
| delegation-service.ts:635–672：turn completed + followUps completed + 无 workspaceError → child result completed；仅 Git 合入证明 | 已有结果 revision/通知、提交与合入证明、原会话返工、2 次 merge failure 需处理供参考。 | completed/文本不代表审核通过，merge check 不是 B 语义审核。必须独立 typed PASS/FAIL、校验 B 是同工作冻结且当前有效的具体实例（A≠B），B 的 task/attempt/session/native receipt 与 review current artifact digest 绑定，旧 V1/跨工作/重复/同键不同内容/缺字段均不得发最终交付；判定更新原子化。在同一产物有新版后标记旧审查失效，bounded retry、unknown/冲突阻塞升级负责人。 |
| wiring.ts:336 trustedRead 现仅对 Codex provider 标记；delegation-service.ts:227–247 对无法证明只读者原有普通委派按写入型串行，而指令仅提示只读 | 现有读写准入及 tier 继承、撤权/过期目标的启动前拒绝，Git 独立 worktree 及共享目录 FIFO。 | D11 不要求模型不同，不等于全执行器只读均具硬约束。对 B 的成果冻结读取、个人工作空间/权限隔离在已支持原生能力上实证；业务硬只读约束无法证明不静默降级。当前普通独立任务在同 Git/SVN/plain 根刻意可并行（生产 P1 测试），Team 任务不能仅走 create+enqueueHost 就假定资源安全，需明确使用专属工作树或 host DirectoryQueue/TaskCoordination 准入；职责编排不等同授权。 |
| delegation-service.ts:216–223/375–401/569–579 检查实时当前 profile revision | 当前 profile 漂移拒绝新接受/真正派发，旧接收凭证保留；tier 查询在下一轮重新计算。 | BOT-25 要冻结模板/实例及实际会话/attempt 的配置修订，模板升级不覆盖已接受工作；实时撤权/实际 provider 不可用必须即时阻塞；历史 view 与当前允许启动区分。原有 profile CAS 不是历史 Bot 修订冻结实现。 |
| agent-store.ts:111–177/575–583 / AgentTask history | 当前 timeline 条目精确 task/item/revision、读取摘要/内容，变动/丢失明确错误、事件水位。 | 普通 timeline item 更新后旧正文文件清理；新增交付物/历史版本快照应拥有明确的持续保留及 ACL 规则，不能只用旧 item 显示为不可变业务产物。 |

## 4. 正式设计前优先专项（不扩大本期编排范围）

- T-D12-1 最小宿主审核合同：实际 SQLite 候选（不改生产 migration），基于本次真实 M14 A/B 兄弟任务接口，不放开递归，宿主接力 V1→FAIL→V2→PASS；通过并行/故障注入验证 typed review、artifact SHA/归属/版本、同键异摘要、重复通知/提交后响应丢失、重开/未知、本地两 Work 隔离、过期结果/不授权交付/返工限制。本次只验证原语及缺失，未验证候选门禁。历史第十六轮候选 Gate 已做 version/type/run/两轴验证，需换到 D11 具体实例绑定的最终合同，不复测历史跨模型强制条件。
- T-D12-2 实际 native 会话接线：在独立测试项目和明确允许的真实 Provider 条件下，两 Bot 同模型（以及不同模型作为可选组合）独立真实 native IDs、分别使用不同 SOP、B 读取冻结文件、返工沿各自会话；B 的 PASS/FAIL 需通过宿主真实来源/当前 digest 记录，不能把输出文本直接变审批。实际 ACL/只读能力无法证明不放行；本次不调用外部真实模型。
- T-D12-3 真实资源/恢复衔接：Team Work 的两个独立任务、普通任务、手动终端并发（项目/子目录同一物理身份、共享/独立写资源）、停止/撤权、异常进程排空/恢复；正式复用 M14/M13/M16 原入口保持旧语义。优先真实 Git 和私有 SQLite crash/restart；用现有 M14 real tests 对照，避免新调度器。
- T-D12-4 Bot 版本及事件/投影：模板/项目实例/Team 配置 revision、旧 Work/attempt 的绑定持久、即时撤权；多个工作和时间线切换不影响后台所有者；合成样例/截图不足。正式应用/安装包验收仍需后置实际接线后执行，对阶段目录保持 I/E/S 条目未开始。
