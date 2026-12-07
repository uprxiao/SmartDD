# B18 宿主队列与真人排队展示分离

2026-12-05；macOS arm64；`feature/0.1.7-bugfix`；基线 [base-commit.txt](base-commit.txt)，源文件 [source.sha256](source.sha256)，候选 [package.sha256](package.sha256)，组件 [package-smoke.json](package-smoke.json)。用户确认：在聊天工作过程左侧聚合待交接数量，归零隐藏，输入框上方只保留真人输入。

- 现场只读核对：截图时实际 7 条 accepted 子结果仍未派发，旧布局逐条显示在真人队列右侧，文案错误为「已送达」。源代码按所有排队输入渲染右侧卡片，并将快照最多 10 条预览用作显示来源。
- 修改：后端完整 accepted 队列独立统计子结果、其他宿主以及真人数量，向快照提供独立有界真人预览；仍保留原 FIFO head、原队列、原调度校验。前端不为宿主输入在真人区创建卡片，只在左侧时间线显示灰色汇总；下方真人队列独立显示真实文字与剩余数。
- U/I：[红测](red-tests.txt) 2 失败，[专项绿测](green-focused.txt) 2 通过；[范围回归](green-range.txt) 390 通过、1 个既有真实墙钟条件用例跳过；[类型检查](typecheck.txt) 通过。

## A 真实打包 App 验收

使用独立 HOME/userData、隔离项目和本机合成 Codex 协议，不使用真实模型或日常数据库。真实 UI 创建首轮历史后退出，在隔离库准备 12 条已持久化子结果/尝试、1 条其他宿主结果及 2 条真人待发输入；重启真实 UI 点击继续，检查实际持久化与原生收据。

- [结果](result.json)：30 项显式断言与 SQLite 持久化校验通过，无渲染异常，两个进程均正常退出，未实际请求线上模型。
- [继续前](before-continue.png)：12 条子结果聚合左对齐 x=504、另外 1 条宿主汇总；真人消息独立显示在右侧 x=704，原队列头为宿主时真人立即发送禁用但删除可用。即使首 10 个 FIFO 预览均为宿主，2 条真人排队仍显示。
- [交接中](mid-dispatch.png)：真实点击继续后计数开始降低；181 个快照中依序观察 12 至 0 全部数量。 [继续后](after-continue.png)：队列及状态汇总均隐藏。
- 原 native FIFO 15 条各 dispatch 一次，12 个子任务结果已交付，无子任务重跑，旧绑定和 [原聊天历史](original-history.png) 保留。 [种子](seed.json)、[原生事件](native-events.jsonl)。
- 驱动：[driver.snapshot.mjs](driver.snapshot.mjs)、[harness.snapshot.mjs](harness.snapshot.mjs)、[queue-db.snapshot.py](queue-db.snapshot.py)、[fake-codex.snapshot.cjs](fake-codex.snapshot.cjs)，[预检](driver-preflight.txt)，[运行](green-app-run.txt)。
- 首轮使用动态回环端口导致 Magpie 预设验证拒绝，未进入业务操作、正常退出；[原失败](first-run-result.json)、[首轮截图](first-run-failure.png)、[首轮驱动](driver-first.snapshot.mjs)。识别预设要求后恢复 B17 已验证的隔离回环配置，预检并使用相同候选包复验通过，未改生产代码或权限。
- 不涉及用户另外反馈的目录交接「提示」展示规则；该项仅[定位](../../../../../review/bugfix-20261205-directory-handoff-notice.md)。候选已打包，等待确认替换日常应用。

2026-12-05 用户确认一并修复 B19 目录交接提示，B18 独立候选未安装，已由 [B18+B19 同包复验](../20261205-directory-handoff-diagnostics/README.md) 的候选取代；本记录为原 B18 验收事实，原包哈希仅用于历史追溯。
