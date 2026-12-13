# I267 · A058 Z 等待原因核证

**结论。** Z 的等待原因变化是 A71 同成员队列的诊断优先级，原业务没有改变。该字段差异不阻碍 A058 的「其它 Work 不变」判据。只有六份业务快照不宜单独宣称整条 I/E/S 已全部通过。原实包正常退出、同库复开、协调周期和两次真实点击须与其独立回执合证。

| A2.0 原步骤 | 六份快照实际支持的事实 |
| --- | --- |
| 1 保留原 Task/turn、序位和确认稿，正常退出 | X 已交付和唯一原交付收据全程一致。Y/Z 同成员、两条 accepted 原任务，序位和统一队列顺序始终为 14/15；完整 Task、turn、admission、attempt、输入/请求摘要、source 与原确认稿/版本/字节摘要无改写。`before-exit → closed` 唯一新增是 Z 账内一条另一准入的释放收据，causation 不属于 Z 的被验原 admission。`closed.json` 的相位本身不包含原进程正常退出回执。 |
| 2 同库冷开，覆盖协调周期且不自动派发 | Y/Z 都由 running 进入 awaiting-continue，原版本各增 1 并记录原重启等待。`cold-start → cold-after-window` 实隔 2403 毫秒，X/Y/Z 全量业务投影相等，Y/Z 原各零 native 启动、零决定及零预算。协调周期计数未出现在六份投影。 |
| 3 实际首次继续，重复相同操作 | 一份 `local-user` 的继续决定仅属于原 Y Work，版本加 1。原 Y 的 admission、Task/turn、正文/source、序位及尝试键保持，真实开始正好一次，预算原操作仅一笔且 `issued`。首次后多一个未原生启动的 turn 行，真实原生启动仍只有原 Y 的一次。重复前后全 X/Y/Z 投影深度相等，零新增决定、预算、原生或成果。用于证明动作确实经过页面的实际输入/响应保留在原 owner 证据。 |
| 4 原序位、另一个工作和旧历史 | Y 由同一原序位 14 继续，Z 仍 awaiting-continue、queued/accepted，原序位 15、任何原身份/输入、账及未发状态不变。`cold-after-window → after-first-continue` 的 Z 全量差分精确为 `original.reason` 一项。X 的交付、原历史和两份封存件完全相等。Y 尚在运行，验收原文要求合法唤醒和一次推进。 |

A71 `admission-service.ts:239` 对 queued 行先检查同一 `member_id` 是否已有 `claimed/unknown`，第 242 行记 `stable-member-busy-or-unknown` 并拒绝领取。若未被这道判断挡住，第 248–249 行再核工作、版本及当前资源。第 121 行会在 awaiting-continue 时给 `work-paused-or-terminal`。第 161–165 行仅刷新 queued 行 `reason` 和等待诊断事件。Z 的 Work 仍由自身状态机控制。任务栏可见诊断变动，Work 的 `awaiting-continue` 仍显示「等待继续」。同一 C 成员由合法 Y 实际占用时，Z 正好出现这个更早检查的最近判断原因。

复核只读取指定六份已完成 JSON、原合同及 A71 冻结源码。文件及每条 SHA 已在 `i267-result.json`；无实际库、账号、App、模型和公共账操作。复验 `node /private/tmp/willyou-a058-wait-reason.qa9qslzh/verify-i267.mjs`。
