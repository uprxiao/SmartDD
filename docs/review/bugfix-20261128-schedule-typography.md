# 2026-11-28 定时任务视觉一致性修复

## 范围与依据

用户提供 WillYou 首页及定时任务列表截图，要求以后者统一到前者的字体、颜色及组件样式，并覆盖各弹窗，做好测试。只调整定时任务模块视觉及导航选中反馈，不改调度、权限、Agent、数据或工作树业务规则。

- 共用首页侧栏主题变量、导航与分组字号、字重、行高、标题及图标定位；定时任务页面主标题直接共用首页的普通字重及 26/22/20 px 响应式规则。
- 列表、搜索与筛选、计划详情、通知、运行结果/执行过程，以及新建、编辑、权限、删除、重新绑定、清理工作树等场景按 14 px 常规文字、12 px 辅助文字及 18 px 弹窗标题统一；保留共享 Agent 模型选择器和 Markdown 菜单的现有样式。
- 控件继承主题语义颜色，使用相同边框、圆角、按钮、禁用与焦点反馈；保留系统原生选择、时间及目录选择行为。F16 原型同步修正，已确认 P1.1 历史快照不变。

## 验收与故障处理

- 开始时分支 `feature/0.1.7-bugfix`，工作区/暂存区无未提交改动。
- 首轮新增浅/深色回归四条在原代码均失败；原因是定时任务侧栏使用单独的次级文字色，弹窗及表格字号、权重不统一。
- 实际打包 App 第一轮发现 880 px 深色窗口的首页标题为 22 px 而定时任务仍 26 px，已从源头共用 1000/850 px 两档响应式规则。[修复前测量](evidence-20261128-schedule-typography/responsive-before-fix.json)、[修复前截图](evidence-20261128-schedule-typography/responsive-before-fix.png)。
- 800 px 窗口截图发现通用控件最小高度覆盖了提示词文本框的独立高度；将 34 px 最小高度限定到单行控件，桌面/窄屏文本框分别保持 250/160 px 最小高度，补软件回归及实包高度断言。[修复前截图](evidence-20261128-schedule-typography/compact-before-fix.png)。
- 初次打包时已生成的 LibreOffice 资源签名验证失败、重新挂载 DMG 又被沙箱限制；保留原生成资源、使用原锁和官方已校验本地 DMG 在允许的原生环境重新生成。未改资源锁或产品代码以绕过验证。之后标准 `pnpm package` 及 native smoke 通过。
- 隔离真实 App 驱动前置经 `node --check` 和 `scripts/lib/check-cdp-expressions.mjs` 预检；曾因合成 Magpie 使用了与项目既有固定本机协议不同的临时端口、上次通知导航状态、主题选择浮层结束时序而失败，按实际原因修正驱动后复验。上述为夹具问题，不计为产品功能通过或失败。

| 层级 | 实际结果 |
| --- | --- |
| 软件范围回归 | 5 个测试文件，82 项通过；包含定时任务组件状态、两种主题、四类确认弹窗、日期/间隔/周/月/Cron 输入，以及相关首页导航和 Agent 选择器回归。 |
| 类型检查 | `pnpm typecheck` 通过。 |
| 原型 | 定时任务模型及原型公共模型 34 项通过；Vite 构建成功。 |
| macOS arm64 包 | 标准 `pnpm package` 通过；native smoke 全部通过；包内 renderer CSS 与本轮输出逐字节一致。 |
| 真实 App | 独立 HOME/userData、实际副屏、后台 CDP UI 操作，1440×900 浅色、880×650 深色及 800×600 浅色，89 项断言通过，25 张页面截图；实际创建暂停计划、打开权限确认后取消、打开删除确认后取消、执行一轮本机合成 Agent 任务成功，并在两种主题下查看结果、过程和配置；渲染异常为 0，隔离 App 正常退出。 |

最终 app.asar SHA256：`5192904442166971eee38aed6c6f7c71d0132c377592f7233e2047076f20d1fa`；包内 renderer CSS SHA256：`cc1bf201ec6004a5d420f692ef30b7edbe3aa1af263cef2632be759b2e108e4b`。实际证据：[断言及环境](evidence-20261128-schedule-typography/final-report.json)、[真实 App 驱动快照](evidence-20261128-schedule-typography/driver.snapshot.mjs)。驱动复用了[原 M16 合成模型夹具](../里程碑/M16_定时任务/验收/证据/开发与候选-20261125/candidate-10-long-title-visual/model-fixture.snapshot.ts)，实际测试运行只使用本机合成服务及独立数据。原生系统日期/目录选择器的外观由 macOS 管理，本轮保持其原生行为，不宣称改造或实测系统弹窗皮肤；重新绑定、清理工作树的共用确认弹窗在软件层验证，未创建真实工作树或绑定以单独执行相关实包业务。F16 原阶段完整业务验收结论不因本次视觉专项而改变。

代表截图：[浅色列表](evidence-20261128-schedule-typography/ylight-list.png) · [浅色新建](evidence-20261128-schedule-typography/ylight-form.png) · [深色列表](evidence-20261128-schedule-typography/ydark-list.png) · [深色编辑](evidence-20261128-schedule-typography/ydark-form.png) · [智能体选择](evidence-20261128-schedule-typography/ydark-agent-model-picker.png) · [权限确认](evidence-20261128-schedule-typography/ydark-permission-confirm.png) · [删除确认](evidence-20261128-schedule-typography/ylight-delete-confirm.png) · [运行结果](evidence-20261128-schedule-typography/ydark-run-result.png) · [窄窗口表单](evidence-20261128-schedule-typography/ylight-compact-form.png)。
