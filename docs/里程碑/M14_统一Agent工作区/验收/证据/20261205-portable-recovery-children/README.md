# B17 多 Agent 上下文安全恢复：验证证据

- 日期：2026-12-05，macOS arm64；分支 `feature/0.1.7-bugfix`，版本 0.1.7，基线提交见 [base-commit.txt](base-commit.txt)。
- 依据：[M14-R04/R06](../../../需求.md)、[B17 用例](../../测试用例.md)。本轮不修改业务目标、权限策略、模型选择或既有历史交接预算。
- **故障根因**：真实反馈的长会话原生占用 357298/475000，25% 工作预留后可用于历史交接的空间为零。同时已完成子结果在 `queued_for_parent` 尚待回父。原恢复条件把待交接结果当成活跃未收口子任务，一方面拒绝替换原生绑定，另一方面结果只有主任务重新发送才能继续；队列头在尚未派发、未取得原生回执前被标记为 REJECTED。原现场只读核对有 2 条具有完整证据的误拒绝回执、另有待交接结果，未修改日常数据库。
- **修正**：使用专用于原生安全换绑的收口判定，在可靠退出/资源释放后重新调度；不改变正常等待子任务和目录调度语义。仅在用户显式继续时恢复确切从未派发的旧子结果记录，同一输入至多退休一次原绑定。原错误诊断仍可查。
- **范围**：相关源码、测试清单及摘要 [source.sha256](source.sha256)；候选包相对基线的改动生产源码摘要 [package-production-source.sha256](package-production-source.sha256)。打包后只新增测试断言和验收文档，未改变生产输入。实际包 [package.sha256](package.sha256)，组件自检 [package-smoke.json](package-smoke.json)。

## U / I 红绿回归

- [协作恢复红测](red-coordination.txt) 两条均在旧实现失败，主任务尚未派发的结果误标 failed。
- [兼容恢复／界面红测](red-legacy-and-ui.txt) 五条失败、一项既有检查通过；截取原始测试名、关键失败和结果，省略合成 DOM 长输出。
- [初次范围绿测](green-range.txt)、[增加限次、定时来源拒绝及历史诊断后的范围回归](green-range-extended.txt)、[恢复限次](green-reset-limit.txt)、[非法候选、诊断专项](green-negatives-and-diagnostics.txt)、[协作、审批及 Git 合并联合验证](green-coordination-guards.txt)。
- 首次扩展测试类型检查发现测试条件返回了可能 undefined 的布尔值，修正测试夹具表达式、不改生产行为；[失败记录](typecheck-test-fixture-failure.txt)。首次审批测试驱动字段名错误，[原失败](guard-test-fixture-failure.txt)，修正夹具后原断言通过。
- 最终范围回归和类型检查见 [green-final.txt](green-final.txt)、[typecheck.txt](typecheck.txt)；原有一条真实墙钟条件测试未启用，不计通过。

## A 真实成包，后台 CDP

真实候选包独立 HOME/userData、临时项目、合成 Codex 原生协议，fixture 本地端口不使用线上模型或日常凭据。以真实界面发起第一轮、得到原生用量遥测及回复，正常退出后在**隔离数据库**准备准确的旧版拒绝、子结果及队列；重启通过真实点击继续入口恢复。只读 SQLite 及线路记录核验结果。

- [通过结果](result.json)：23 项显式断言全部通过，另有独立 SQLite 业务校验；33 次状态观察包含 closing→null；两个 App 进程 code=0，渲染错误=0。
- 初始历史 [截图](original-history.png)；重启后 [继续前](before-continue.png)（无新增 turn/start）；[继续后](after-continue.png)、[原错误诊断仍可展开](original-error-diagnostics.png)。
- 原 2 个 failed、1 个 accepted 宿主通知、1 个 accepted 真人输入均按原 ID 和相同 FIFO 完成，没有重复派发，无子任务重跑；旧 nativeId 恰好恢复一次（排除能力探测），新绑定承担后续 4 次派发。原始聊天保留，旧错误已从聊天移除仍有诊断和审计。 [合成种子](seed.json)、[原生调用记录](native-events.jsonl)。
- 驱动 [driver.snapshot.mjs](driver.snapshot.mjs)、[harness.snapshot.mjs](harness.snapshot.mjs)、[合成协议](fake-codex.snapshot.cjs)、[数据库夹具](legacy-db.snapshot.py)、[预检](driver-preflight.txt)。可读快照与文本日志只清理尾随空白；原样执行驱动另存为 [driver-executed.mjs.gz](driver-executed.mjs.gz)，解压 SHA256 为 69a600f7c23ae38c4d81860b8c909544b9540f7e35cc56eec0be07610bc4204b。复跑应复制到本次独立临时目录并依脚本参数更新包路径和哈希。
- 初次默认沙箱拒绝 127.0.0.1 监听：[拒绝结果](sandbox-loopback-failure.json)。获本机隔离测试授权后，以同包测试；[首次测试](first-driver-result.json) 核心业务成功，驱动的 thread/resume 断言误将能力探测及新绑定正常复用计入旧绑定。保留 [首次驱动](driver-first.snapshot.mjs) 和 [截图](first-driver-after-continue.png)，修正为按原 nativeId 计数，又针对重启前不发、原历史/原错误诊断增加可观察断言，第二次完整复验通过；同包未重打。
- **边界**：A 验证宿主通知为队列头的重启及恢复全过程；活动子任务、审批、工作副本合并、仅旧错误无当前队列、停止与延迟退出等安全边界由 I/U 测试验证。不将合成协议认定为真实在线模型质量或真实个人会话已恢复。待用户确认日常实例退出后才安装。

## 安装回执（2026-12-05 22:56）

用户确认后已替换 `/Applications/WillYou.app`，旧版已备份，安装包与已验收候选的 app.asar SHA256 完全相同，已成功启动。见 [安装记录](install.txt)。日常任务是否继续由用户显式触发。
