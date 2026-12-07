# 2026-12-02 bugfix：聊天时间线与图表专项验收

- 分支：`feature/0.1.7-bugfix`；修复前基线 `0fb65a2cd972a753c5fe87bb8611605684d72bf7`。
- 最终生产／原型 src 哈希清单的 SHA-256：`e1f853a68c3d2239b43a6aaf86e498af2d24e73a4ff836bc34c1031a179f0323`。清单在下方本地证据根的 `current-source.sha256`，后端及前端测试分别在冻结的独立副本运行，源码差异与各自复验范围核对一致。
- 包：macOS 26.6.1（25G76）arm64，WillYou 0.1.7，Electron 42.11.14；`release/mac-arm64/WillYou.app`。app.asar SHA-256：`9ba828c6a12b85fc640d97566383d1cddec77d0a090f1d5476402d1ae5238ffe`。
- 原生执行器：Codex CLI 0.171.0、Claude Code 2.1.332，真正的 App 输入框及宿主 MCP 委派；模型服务为本机确定性合成 fixture，不使用真实模型账号。新的测试 HOME、CLI HOME、userData、工作目录；后台 CDP 按 PID／路径／界面身份核对，在副屏运行；不操作日常实例及凭据。最终 App 正常退出（code 0），无 renderer exception 或模型夹具错误。

## 三个用户可见问题

| ID | 层级／数据与操作 | 实际结果 | 状态及证据 |
| --- | --- | --- | --- |
| B01 | U／I／A：委派两个子任务，第二个由第一个真实结果通知唤醒后创建；之后无关真人续聊，并重开任务。 | 两个独立创建 item 对应同一个最初真人 turn；继续发送后旧卡片仍在原轮且排列在新用户消息之前，右侧全局关系仍含两项。新一轮独立子任务、未加载旧历史回归通过。 | **通过**。[原轮](05-host-children-original.png)／[续聊后仍保留](06-host-children-after-continuation.png) |
| B02 | U／I／A：持久流式 checkpoint、超预览长正文、切换任务；真实 Codex 及 Claude 分段输出；规范协议层 Antigravity、终态缺失、迟到、重启及上限。 | 开头、末尾均显示，切回仍在同一持久条目；两种真实原生执行器完整终态覆盖同 item，均无重复正文；纯文本提示词优化旧临时预览合同仍成立。 | **通过**。[Codex 首段](01-stream-prefix-light.png)／[Claude 首段](07-claude-prefix-dark.png)／[Claude 终态](08-claude-final-dark.png) |
| B03 | U／I／A：发送未闭合、随后闭合的 Mermaid；结束后检查历史、错误图表、普通代码及查看／隐藏源码、浅深主题；U/I 验证复制和取消、安全、限额。 | 未闭合时为代码；闭合时渲染真实节点及分支路径，图像非空且宽度适配；深浅主题像素校验不同；失败保留原因和源码，普通代码未变化。 | **通过**。[浅色实时流程图](02-mermaid-light-live.png)／[深色历史流程图](04-mermaid-dark-history.png)／[错误回退](03-mermaid-invalid-source.png) |

实际包验收：[机器可读结果](result.json)（31/31 断言、12 次回环模型请求、退出 code 0），[冻结驱动](driver.snapshot.mjs)。预检 `node --check` 及 `scripts/lib/check-cdp-expressions.mjs` 均通过；动态表达式在实际执行中验证。驱动内私有路径是本次证据身份，复验需建立新的隔离运行根。

## 范围测试与失败复验

| 范围 | 结果 |
| --- | --- |
| 修改前红测（5 文件） | 8 条新增测试全部失败，证实原缺陷；修复后首批 9 条（含既有 A45）全绿。 |
| 主进程 Agent、文件控制及计划任务调用方（39 文件） | 555 通过、14 条既有 opt-in 跳过、0 失败。包括独立回环的 3 条 Gemini relay、纯文本优化及调度 52 条。 |
| 前端 Agent 任务、store、Markdown、计划任务界面（42 文件） | 391 通过、87 条既有 opt-in 原生验收跳过、0 失败。 |
| 共享原型 | M14 34 + M9 297 + parity 5 + M13 57 = 393 通过。 |
| 构建 | `pnpm test:prepare`、`pnpm typecheck`、`pnpm package` 成功；包内 SQLite、PTY、voice、file broker、office renderer、file watcher 自检通过。 |

失败审核：首次范围测试暴露纯文本提示词优化 P07／P09／P15 中临时正文不应落库的回归；禁用该执行契约下的聊天检查点并保留原有 metrics 与短期 live preview，原测试不改，复验全通过。新增前端 B01 测试遗漏全局关系面板的清理，影响既有 A29/A74，单条验证正常，按测试生命周期复位后全部通过。Gemini relay 首次因沙箱禁用回环监听失败，安全隔离本机回环复验 3/3 通过。真实包第一次设置两份相同 provider/tool 配置被正确拒绝，改为一个多模型配置；第二次误将故意错误图表应保留的源码纳入有效图表隐藏断言，失败现场表明有效图表已正确隐藏源码；修正断言作用域，同一个包哈希第三次全部通过。没有删减步骤或修改产品预期。

不计入本次通过：需外部真实账号、真实模型、额外 native 文件夹具和耗时 opt-in 的 101 项；不是全平台或完整 M14 release 验收。系统剪贴板行为按组件层验证，未在日常系统剪贴板做操作。Antigravity 在规范协议及服务层回归，未用在线 Gemini 做对话。

本地原始日志和三次实包现场路径：`/private/tmp/willyou-bugfix-20261202-4tAvrD/`。关键日志：`red.log`、`green-first.log`、`qa-backend/backend-final-scope.log`、`qa-backend/backend-fix-recheck.log`、`qa-backend/backend-loopback.log`、`qa-renderer/qa-renderer-scope-retest.log`、`qa-renderer/qa-prototype-*.log`、`typecheck-final.log`、`package.log`、`real-app-run{,2,3}.log`、`app-run-{xbSTCq,hfdbxQ,GAXP3G}`。只归档合成测试的结果／截图及驱动，不纳入隔离数据库、临时执行器目录或日常数据。

## 装机核对

2026-12-02 用户明确同意退出并安装。核对旧应用已停止，未强制终止；旧包备份到 `/Users/liubu/Downloads/WillYou-旧版备份-0.1.7-20261202-161206.app`，app.asar SHA-256 为 `7b8644395753c36d22aed7b563f6d0755ff2f9586aee4d71c4a21d894f2f35b3`。

新包安装到 `/Applications/WillYou.app`，app.asar SHA-256 与专项验收包完全一致；正常启动且 macOS 报告已启动完成。保持 0.1.7，不推送、不合并、不打 tag。安装日志见本地证据根 `install.log`。
