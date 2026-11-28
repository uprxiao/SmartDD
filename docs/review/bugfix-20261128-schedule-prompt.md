# 2026-11-28 定时任务三项交互修复（方案 B）

用户已明确选择方案 B，完成此前 [三项调研](../里程碑/M16_定时任务/调研/20261128_提示词编辑器与宽限期复审.md) 的实现与联合回归。现行 [F16 需求](../里程碑/M16_定时任务/需求.md) 是产品规则唯一来源。维持此前已完成的 [首页字体及主题一致性](bugfix-20261128-schedule-typography.md) 和 [AM/PM 时间选择器修复](bugfix-20261128-schedule-time-picker.md)。不引入第三方新依赖，不实施所见即所得方案 C。

## 实现

- 宽限期：共享配置 `src/shared/schedule-grace.mjs` 同时用于正式 App／主进程 schema／现行原型，新增 180、300、480 分钟，兼容原四档与默认值。已有 SQLite integer 列可直接存储，不需要迁移。计划详情显示相同人类友好标签，绑定重确认仍保留原宽限值；调度时序原规则不改。
- 提示词：复用 CodeMirror、原始换行 state field、语法高亮 Worker 和 Markdown-it，组件 `src/renderer/features/schedules/prompt-editor.tsx` 在新建和编辑及原型中复用。编辑状态和预览状态独立，切换保留光标及撤销历史。预览不会加载远程资源、打开链接或执行原文中的任何内容；入库保持原始字符串。
- 时间选择器：沿用已修组件，AM 固定在上方、PM 固定在下方，浅色选中黑底白字，深色采用主题高对比色，写入 24 小时时间值。没有引入新的日程或权限规则。

## 实际验收

| 层级 | 实际结果 |
| --- | --- |
| 软件红测 | 3 个失败，32 通过：旧 schema 拒绝新增宽限、旧 UI 缺档及缺少预览。见 [红测记录](evidence-20261128-schedule-prompt/red-test-summary.txt)。 |
| 软件 U/I | 7 个文件 60 项通过，覆盖完整定时任务主进程测试目录与编辑器、工作区测试。含七档精确边界/+1ms、快照及计划持久化、列表、预览、撤销、保留 CRLF 及安全预览。`pnpm typecheck` 通过。 |
| 原型 P | 原型模型测试 35 项通过，Vite 生产构建通过。没有宣称共享原型的独立真实窗口测试。 |
| 打包 | `pnpm package` macOS arm64 通过；native smoke SQLite、PTY、语音、文件代理、Office、文件监听全部通过。 |
| 真实 App A | 先 70 个断言全部通过；复用同一产物、独立新数据目录补验 Cmd+]/[、深色及窄窗高亮，最终 **73 个断言全部通过**。两个测试实例均经正常退出，最终一轮重启前后退出码均 0。浅色 1440×900、深色 880×650 和 800×650；原文、换行及两个尾空格保存/编辑/重启一致，新档 3/5/8 小时实际保存，AM/PM 顺序、配色及 12 点转换正确。重启前后 renderer JS 错误均为 0。 |
| 系统 S | CDP 输入中文为真实页面输入，非物理中文输入法候选或真实系统焦点测试；IME 组合键防误触已软件验证，系统 IME 未执行。不涉及真实日常计划、外部模型调用、原生日历/文件选择器及其他平台。 |

App `app.asar` SHA256：`efa559c8ba4e0e7a5ebb6959b6efd409bb354569c4ddb9c3186e1ee8310cf4df`。基线分支 `feature/0.1.7-bugfix`，HEAD `c2dcfab9f`，包含此前暂存 UI 修复及本批待提交内容。软件/原型/真实 App 各层结果不与主里程碑 A01–A52 重复计数。

实际证据：[第一次通过](evidence-20261128-schedule-prompt/first-pass-report.json) · [最终断言、隔离环境及进程退出](evidence-20261128-schedule-prompt/final-report.json) · [驱动快照](evidence-20261128-schedule-prompt/driver.snapshot.mjs)。复现时在临时驱动目录将 [既有 M16 合成模型夹具](../里程碑/M16_定时任务/验收/证据/开发与候选-20261125/candidate-10-long-title-visual/model-fixture.snapshot.ts) 拷贝为 `model-fixture.ts`（SHA256 `d4ad864ca9ff44769ddfc72c619c0d62731a01e3b3ff4037dfe75d02155a55df`），使用项目公共 Electron harness；`node --check` 及 CDP literal expression 预检通过。未以修改 DOM、store 或业务保存 RPC 模拟页面操作，保存结果通过只读 RPC 核对。

截图：[编辑（浅色）](evidence-20261128-schedule-prompt/light-source.png) · [预览（浅色）](evidence-20261128-schedule-prompt/light-preview.png) · [AM/PM](evidence-20261128-schedule-prompt/light-pm.png) · [编辑（深色）](evidence-20261128-schedule-prompt/dark-source.png) · [预览（深色）](evidence-20261128-schedule-prompt/dark-preview.png) · [窄窗重启后](evidence-20261128-schedule-prompt/dark-compact-restart.png)。

隔离验收结束时尚未替换正式安装。2026-11-28 13:11（本机时间），本人确认已退出并授权覆盖 `/Applications/WillYou.app`，安装前确认旧实例没有运行；将旧版完整备份至 `~/Downloads/WillYou-旧版备份-0.1.7-20261128-131136.app`，新包安装后的 app.asar SHA256 与上方验收包一致，旧版 app.asar SHA256 为 `76e7569041da00a3385f669f56d9f5ddfc914efca43551ccfce471074a61f77c`；正常打开安装路径，主进程 PID 5799。未改版本号或用户数据。此批随后按项目规则本地提交，不推送。
