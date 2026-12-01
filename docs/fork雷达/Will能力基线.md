# Will（WillYou／SmartDD）能力基线（供 fork 雷达对照）

更新：2026-11-30（v0.1.7，`main` 之上 feature 分支）。只写已交付或在做的能力的一句话摘要，详细边界以[需求池](../需求池.md)和各阶段入口为准。fork 雷达分析时，先对照本表判断“已有／部分有／没有”，不要把已有能力当作新建议。

## 定位与目标

- 现在：Electron 桌面 AI 开发工作台。本机项目、终端、文件、内置浏览器和三方应用都能交给 CodeAgent（Claude Code、Codex，另外接入了 Antigravity）使用。
- 目标：成为“数字员工”，做软件开发一条龙。下一步要在稳定的多 Agent 基座上建**全自动 Bot 小组**：小组分角色，用户只给一个需求，小组自动完成调研、开发、测试和构建。
- 当前重点：对标 Orca、T3 Code 一类的多 Agent 开发工具。

## 已有能力

| 领域 | 现状 | 来源 |
| --- | --- | --- |
| 技术栈 | Electron + React 19 + electron-vite + better-sqlite3/drizzle + node-pty/xterm；结构为 main/preload/renderer/shared，渲染进程通过 RPC 调用主进程 | M1 |
| 项目／连接 | 项目可关联多环境数据库、服务器和 SSH，凭据放在 Keychain；支持加密导出和导入 | M2、M8 |
| AI 配置 | 扫描本机 CodeAgent 工具，单独管理 Provider，再组合成运行配置；任务权限档位分请求批准、帮我批准、完全访问 | M13 F29／F31 |
| 统一 Agent 工作区 | 一个任务界面统一 Claude 和 Codex：同一任务可切换 Provider 续聊；上下文接续；待处理请求面板（审批、提问、计划）；目标与计划；每轮写入的差异（Git 用私有索引，SVN 和普通目录用影子 Git）；消息队列 | M14 F32 |
| 多 Agent 委派 | 父 Agent 通过宿主 MCP（`wy_delegate`、`wy_observe`、`wy_send`、`wy_cancel`、`wy_targets`）异步委派子任务。有任务关系卡，子任务的问题和结果回送父任务。写入委派默认共用目录、串行执行；需要时可建独立 worktree，路径为 `~/.willyou/worktrees/...`。互不相关的独立任务并行。**目前没有**团队模板、角色、强制阶段工作流或阶段间的产物闸门 | M14 R05–R07 |
| 插件／Skill／MCP | 插件化，按 CLI 自动发现 Skill 和 MCP，统一纳管并为各 Agent 写入配置；每个 Skill 只存一份（`~/.agents/skills/willyou-*`）；本地文件夹或 zip 安装；**没有**市场和版本提醒（F30） | M11、M13 |
| 三方应用 | 禅道（只读）、Foxmail 邮件（读取和发送，发送须本人审批）；应用接入标准为 Skill/SOP 指导 Agent 使用 MCP 或 CLI | M10、M11 |
| 文件工作区 | 复刻 Codex 的本地文件浏览、预览和终端 | M9 |
| 内置浏览器 | 可见、持久登录态、按 profile 区分；Agent 通过 CLI/MCP 读快照、点击、填写、截图、抓 HAR；任务之间的网页授权；直接用 CDP 跑测试 bundle；单窗口承载（BaseWindow+WebContentsView） | M12、M15、M16 F36 |
| 定时任务 | 给任务安排执行时间，无人值守运行，可以查看运行结果；无人值守沿用权限档位；外部 Webhook 触发**未做**（F37） | M16 F16 |
| 语音 | 唤起 Typeless 输入；自研语音识别未做 | M7 |
| 原型 | 共享原型工程 `prototypes/m6-codex`，UI 逐项复刻 Codex；没有专门的设计品味或审美 Skill | AGENTS.md |
| 验收 | 打包后的真实 App 通过 `scripts/lib/electron-harness.mjs` + CDP 自动验收；三 Agent 并行测试；评审／回执文档流程 | AGENTS.md |
| 研发流程 | 需求池 → M 阶段（需求、调研、原型、技研、验收、交付）→ 用户评审授权 → 开发 → 打包验收；目前由人和单个或多个 Agent 手动推进 | AGENTS.md |

## 明确的空白（优先参照）

1. **Bot 小组**：角色（PM、架构、开发、测试、评审）、长期身份和记忆、Bot 之间的消息、阶段流水线、阶段闸门、打回与返工。
2. **需求 → 交付全自动**：调研、开发、测试、构建串成一条流水线，每个阶段可以单独换模型，产物强制交接。
3. Computer Use（F26）、Webhook 触发（F37）、插件市场（F30）、应用内升级（F12）。
4. 前端或原型的“品味”：设计方向、参考图、反 AI 味的规范。
5. 移动端远程查看和控制。

## 已分析过的参考（不重复深挖，只看增量）

Orca、T3 Code、LobeHub、DS-Bot（2026-11-25，见 `/Users/liubu/hx/3.GitHubProject/多Agent协作-四项目源码分析.md`）；Paseo、Lime（`orca-paseo-lime-automation-comparison.md`）；pstack（`docs/pstack-t3-deep-analysis-2026-11-14.md`）；Yoda（`docs/参考项目调研与选型建议.md`）。
