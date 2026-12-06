# B18+B19 合并候选验收：目录交接提示分流

日期：2026-12-05，macOS arm64；分支 `feature/0.1.7-bugfix`；基线 [base-commit.txt](base-commit.txt)；合并源摘要 [combined-source.sha256](combined-source.sha256)；[候选包 SHA256](package.sha256)、[成包自检](package-smoke.json)。覆盖此前 B18、追加 B19 两项。B18 旧候选的历史证据保留，但不作为本次安装包。

- [实际根因与只读证据](../../../../../review/bugfix-20261205-directory-handoff-notice.md)：截图所示 directoryHandoff 有原 detail、缺少明确标题且未归类诊断。常规记录属于内部安全目录交接，而非执行错误。
- 修改：普通 directoryHandoff 只进入运行诊断，显示「目录交接」与可展开详情。显式异常不因新增分类隐藏，原显式 diagnosticOnly 语义不变。portableContextRecovery、portableResultRecovery 分别命名「原生会话安全恢复」「已恢复待交接子任务结果」。其他记录、原事件、交接与调度规则不变。
- [2 项红测](red-tests.txt)复现；[2 项专项绿测](green-focused.txt)通过；[合并范围复验](green-combined.txt) 392 通过、1 原有条件用例跳过；[类型检查](typecheck.txt)通过。

## 真实成包 A 层，独立环境

同一真实候选二次启动，独立 HOME/userData 与测试目录、合成原生 Codex，正常退出后仅在隔离数据库准备历史及队列；真实界面点击、原生回执与只读 SQLite 判定，不使用日常任务或线上模型。

- [结果](result.json)：44 项显式断言（B18 的 30 + B19 的 14）及持久化全部通过；无 renderer error、无实际模型 HTTP 请求，两个进程正常 code=0 退出。合并包首次执行即通过。
- [B18 继续前](before-continue.png)、[交接中](mid-dispatch.png)、[归零](after-continue.png)：182 次观察完整记录 12→0，宿主左侧汇总、两条真人排队独立可见，FIFO 15 条输入原 ID、原绑定依次仅一次，无子任务重跑。
- [B19 运行诊断](directory-diagnostic.png)：真实点击「更多 → 运行诊断」，两条常规 directoryHandoff 已从聊天移除，并显示「目录交接」，分别真实展开、核对各自完整 detail。
- [真实警告及恢复提示展示](visible-real-and-recovery-notices.png)：guardianWarning、合成未知记录及两个有明确标题的恢复通知仍在聊天，分别实际展开核对 detail；没有误送到运行诊断。该截图刻意构造非目录交接的未知「提示」，用于证明原未知记录没有被误隐藏。继续队列后复核历史分流保持。
- [原历史](original-history.png)、[种子](seed.json)、[入队/原生派发日志](native-events.jsonl)；[驱动](driver.snapshot.mjs)、[夹具](queue-db.snapshot.py)、[合成协议](fake-codex.snapshot.cjs)、[公共驱动](harness.snapshot.mjs)、[预检](driver-preflight.txt)、[执行日志](green-app-run.txt)。
- B18 初次动态端口导致供应商夹具验证拒绝的失败证据保留在 [B18](../20261205-host-queue-display/README.md)，合并候选继承已验证回环输入，不绕过产品验证规则。待用户确认替换日常 App。
