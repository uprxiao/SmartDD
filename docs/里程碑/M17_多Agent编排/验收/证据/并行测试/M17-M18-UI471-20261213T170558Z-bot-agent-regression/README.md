# R471 Bot 与 Agent 回归

在签封 R471 的匹配 Electron 和 SQLite 运行时，串行运行主进程 Agent、Bot 和渲染端 Bot 相关测试。把工作区现行团队规则测试纳入补验，核对 70 个已跟踪测试文件合计 1290 项通过、27 项跳过，另两份打包前隔离夹具共 166 项通过、11 项跳过。按同一文件、同一名称和顺序归并真实重跑结果。

首轮有 15 项失败。其中 11 项在初始沙箱无法监听本机环回端口，4 项隔离夹具缺显式临时证据目录。按同一原测试配置相应运行边界，15 项全部通过。跳过的测试按原前置逐项补跑，应用端真实任务结果仍据各正式用例独立归账。

[逐文件去重结果与重跑判据](local-bot-and-agent-baseline/attempt-001/combined-regression.json) · [校验清单](local-bot-and-agent-baseline/attempt-001/manifest.json)

按原跳过前置启用本机工作树、进程收尾、真实队列等待、原生历史和本机模拟服务的档位验证。18 项原跳过的测试补跑通过，已跟踪测试去重汇总为 1308 项通过、9 项待补。

[物理与计时补跑](local-bot-and-agent-baseline/attempt-002/optional-local-native-and-history.json) · [校验清单](local-bot-and-agent-baseline/attempt-002/manifest.json)

实际 Claude CLI 的 HTTP 529 恢复与等待量通过。流式响应停顿约 300 秒后，CLI 改用非流式请求并成功返回。原生消息没有重试帧，WillYou 没有重试状态条和等待量，保留原用例失败。主范围去重后为 1309 项通过、1 项失败、7 项跳过。独立补验的模型档位、权限及 Skill 相关 10 个文件共 103 项通过。

[原生传输和相邻回归](local-bot-and-agent-baseline/attempt-003/native-transport-and-adjacent.json) · [校验清单](local-bot-and-agent-baseline/attempt-003/manifest.json)

另用同一签包的 Node 运行时复验任务服务、项目转交与数据库隔离，14 个测试文件的 187 项全部通过。范围含同任务竞态、旧会话恢复、转交互斥及子进程中断后的导入恢复。

[任务、项目与数据库回归](local-bot-and-agent-baseline/attempt-004/tasks-projects-and-db.json) · [校验清单](local-bot-and-agent-baseline/attempt-004/manifest.json)

另用独立源码副本，在 WillYou 驱动处理前观察 SDK 交付的事件类型。529 对照收到原生重试帧。流停顿对照 300.3 秒后发出非流式请求并成功，SDK 层仍无重试帧。该结果排查了 WillYou 消息投影丢帧，原用例断言保持。剩余 7 项可选原生回归中，两项需相应独立登录或凭据，五项需当前机器实际 Antigravity CLI。

[SDK 入口复验](local-bot-and-agent-baseline/attempt-005/sdk-boundary-verification.json) · [校验清单](local-bot-and-agent-baseline/attempt-005/manifest.json)

已在独立目录恢复 Google Antigravity 1.5.14 的 ARM64 原厂制品。签名、可执行 SHA 与原验收一致。两份原测试文件共 11 项通过，其中 5 项为先前跳过的原生 ACP 用例，覆盖 Skill 读取与同会话恢复、实际档位和错误、目标完成标记、单次请求认证拒绝后继续、后台任务先后顺序。模型响应来自本机环回夹具。主范围去重累计 1314 项通过、1 项失败、2 项跳过。

[原厂发布](https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.14) · [R471 原生回归结果](local-bot-and-agent-baseline/attempt-006/antigravity-native-loopback.json) · [校验清单](local-bot-and-agent-baseline/attempt-006/manifest.json)
