# 2026-11-28 定时任务 AM/PM 固定排序修复

用户在实际新建计划弹窗反馈：选择 PM 后原先位于 AM 下方的 PM 移到上方；确认要求 AM 固定在上、PM 固定在下，选中项只改变为黑色（深色主题沿现有高对比主按钮色）。宽限期和 Markdown 编辑器仍处于[整体方案复审](../里程碑/M16_定时任务/调研/20261128_提示词编辑器与宽限期复审.md)，未实现。

根因：Chromium `input type=time` 原生弹层内部将当前选中时段滚到列首，应用无法用常规 CSS 可靠改变原生弹层排序。保留原输入框按时分直接编辑和 `HH:mm` 值，隐藏原生时钟按钮，以应用内基于 Base UI 的弹层提供固定时、分和 AM/PM 选项，使用现行主题色，选中只更新 `aria-selected` 与配色。允许独立选时分、完成/外部点击/Esc 关闭；键盘 Alt+↓/F4 打开、列表方向键切换。生产和现行原型共用 `src/renderer/features/schedules/time-picker.tsx`，不改计划保存、时区、日程及宽限业务。

## 回归验收

| 层级 | 实际结果 |
| --- | --- |
| 软件红测 | 新增回归对原代码失败：没有应用可控的时间选择器，原生浮层不能检验固定 AM/PM。 |
| 软件及类型 | 对应工作区、日历、存储和智能体选择器共 4 个文件，60 项通过；`pnpm typecheck` 通过。 |
| 原型 | M16 及公共原型模型测试 34 项通过，Vite 构建通过。 |
| 标准 macOS arm64 打包 | 通过，native smoke 全部通过。 |
| 真实打包 App | 独立 HOME/userData、真实副屏、后台 CDP，浅色 1440×900、深色 880×650；41 项断言通过，5 张截图。点击 AM 和 PM 后顺序及相对位置不变，主题色实际核对；12 PM/12 AM 对应 12:00/00:00，分钟独立选择，直接键盘时分修改、Alt+↓ 打开及 Esc 关闭；真实创建暂停计划后保存 10:35，编辑保存 23:59，读取原计划核对；渲染异常 0，隔离 App 正常退出。 |

首次真实驱动检查 Chromium 内部时间指示伪元素的 CSSOM 返回 `block`，与真实画面单一时钟不符。保留失败日志于临时目录，改为验证应用可控触发器及真实点击打开新弹层，不因该伪元素读数改变生产。未改变或重新打包原产物，随后实际通过。

最终新包 `app.asar` SHA256：`303ff17a4c9ae5ce5f45cd91e249fb0d2816408b6b520e9607f1b3762df2a515`。证据：[实际断言与隔离环境](evidence-20261128-schedule-time-picker/final-report.json)、[验收驱动快照](evidence-20261128-schedule-time-picker/driver.snapshot.mjs)；后者使用与原 M16 视觉验收相同的合成模型夹具。未运行真实日常计划，不涉及日常实例、外部服务、系统中文输入法或原生日期/目录选择器。未安装或提交。此前字体一致性修复与本轮时间修复均保留。

截图：[浅色 AM](evidence-20261128-schedule-time-picker/light-am.png) · [浅色 PM](evidence-20261128-schedule-time-picker/light-pm.png) · [深色 AM](evidence-20261128-schedule-time-picker/dark-am.png) · [深色 PM](evidence-20261128-schedule-time-picker/dark-pm.png)。
