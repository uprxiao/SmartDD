# B23 独立成果与合入解耦 — 2026-12-07 定向验收

## 基线与证据边界

- 当前分支：`feature/0.1.7-bugfix`；构建前 HEAD：`d87eabeee`，含未提交的上一轮时间线位置修复与本轮成果交接修复。
- 构建时 `git diff --cached --binary -- src` SHA256：`ee8b3640b46cc2c94acd47684dc91c3fe5263f298114dffc35aebee7bbaf0d06`（构建后仅补两条测试及文档；生产输入未变）。
- macOS arm64，WillYou 0.1.7 本地 trial 包；`release/mac-arm64/WillYou.app/Contents/Resources/app.asar` SHA256：`cba807d3355836188f5165bfd7d2da38329936877d96f8e6b07b4bd708f7ce0e`。
- 两项实包均用独立 HOME/userData、合成项目、确定性本地原生 Codex JSONL 及真实 WillYou 宿主／UI；不使用日常数据库、D41 真实任务、真实线上模型或账号。真实 App 前置配置使用 IPC，任务委派和合入核对使用真实 UI 输入；Goal 设定为前置。
- 原驱动及原生合成夹具保留在 `/private/tmp/willyou-worktree-check-driver-dH5LVL/`（`node --check` 和 CDP 表达式预检通过）；运行目录 `/private/tmp/willyou-worktree-check-app-T6gGm2/`。驱动快照 SHA256 `64b317969b46736c836edb2fdcc89b2d60a907a7869e1a86044d4af2b8b11799`；合成 Codex 脚本 SHA256 `b422e2237d8552a477f97f0e50d431be069c9272b33cf7155109eaa17c269e73`。
- 时间线回归使用前一轮原样驱动 `/private/tmp/willyou-timeline-driver-gDueeK/`，新的私有运行目录 `/private/tmp/willyou-timeline-app-C7DJwA/`，精确绑定同一候选包。两次正常退出代码 0、rendererErrors 空。

## 测试与结果

| 组 | 实际测试及结果 |
| --- | --- |
| 红测 | 旧版真实结果通知含强制 cherry-pick 指令，且没有只读核对工具，两条核心红测均失败；前端三条红测同样失败。修复后全部通过。 |
| U/I（本地夹具） | 7 个相关测试文件 413 通过、1 既有墙钟条件测试初始跳过；另 34 个私有宿主通道单测通过（沙箱内无法建立 Unix socket，正常本机隔离环境复验 34/34，不改权限检查）。墙钟条件测试单独开启并通过：等待 61058 ms、剩余业务执行预算 59999 ms、产生 1 次效果。补充失败现场和核对期间父 HEAD 变化两条测试通过。共 450 个不同相关测试通过，重复专项不重复计数。 |
| 类型检查与包 | `pnpm typecheck`；`pnpm package`；SQLite、PTY、语音桥、文件 broker、Office renderer、文件 watcher 组件自检通过。 |
| A — B23-01 | 实际主任务委派、真实独立 worktree 创建和宿主子分支提交，父 HEAD 保持、原未跟踪哨兵不带入。结果只交接一次，等待计数归零，未要求合入，原 Goal 在同一绑定和原生创建时间下恢复 active；真实 UI 显示「成果已保存」。[截图](A-saved-unmerged.png)。 |
| A — B23-02 | 真点击「核对合入」，返回未确认，父子 Git HEAD/refs/index/status/diff/文件哈希、turn 队列/native trace/Goal 全部不变；保存了对应 attempt 的核对收据。另在合成私有 Git 库执行明确的单次整合，旧结果仍为未确认，真点重新核对后通过，前后只读不变量再次成立。[未确认](B-readonly-unconfirmed.png) / [通过](C-readonly-verified.png)。 |
| I/U — B23-03、04、05、06 | 使用真实 Git／SQLite／真实协调器的隔离用例覆盖：祖先、补丁等价、-x 记录、linked worktree 未完成状态、Unicode/空格/字面路径、移动 HEAD、错误归属；历史 accepted 通知和超过 32 KiB 原文逐字保留、真人不改、旧核对通知中立化；真实待交接阻塞继续、旧 merge-only 无等待可显式继续；累计返工、新旧 attempt、无变更及失败现场保留。并发核对幂等，未新增用户消息、自动 merge 提醒或 Goal 等待。 |
| A — 上一轮时间线回归 | 同包原驱动两组通过：准确时间戳顺序、真实异步子任务结果锚点、折叠、上下文压缩 running→completed 在原位置更新。[结果](timeline-regression/result.json)。 |

原始实包核对：[result.json](result.json)、[原生合成轨迹](native.jsonl)；长时间目录资格回归：[fifo-wall-clock.json](fifo-wall-clock.json)。

本轮专项核心缺陷已在相关 U/I 与 A 范围验证。未覆盖另一个真实线上模型、日常 D41 原会话、其他平台以及新增验收表所有历史异常组合的全套实包 R/A；不据此把原 M14 全部验收再次标为通过。未安装到日常应用、未提交或推送。
