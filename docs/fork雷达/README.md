# Fork 雷达

用途：每天分析 GitHub 账号 `uprxiao` fork 的开源项目，找出可以补充到 Will 的技术，包括编程和调试技巧、Agent／Bot、多 Agent 编排、浏览器自动化、前端品味等。当前重点是 Orca、T3 Code 一类的多 Agent 开发，以及将来的“全自动 Bot 小组”。

本目录是 fork 雷达的唯一入口。日报里的建议只是候选，确定要做的条目再按 AGENTS.md 登记到[需求池](../需求池.md)，不在这里展开需求。

| 文件 | 说明 |
| --- | --- |
| [Will能力基线.md](Will能力基线.md) | 分析时用来对照的 Will 现有能力和空白；Will 交付新阶段后同步更新 |
| [每日分析提示词.md](每日分析提示词.md) | 每天无人值守运行时交给 Agent 的完整指令 |
| `state.json` | 每个上游上次分析到的 HEAD；`ignore` 是不关注的仓库 |
| `日报/YYYY-MM-DD.md` | 每天的分析结果 |
| `../../scripts/fork-radar/collect.mjs` | 采集新增 fork 和上游更新，输出 JSON；`--mark` 记录本次分析位置 |

## 每日流程

1. `node scripts/fork-radar/collect.mjs --out /tmp/fork-radar.json`：采集 `fresh`（新 fork）和 `updated`（上游有新提交）。
2. 按[提示词](每日分析提示词.md)筛选：跳过与开发无关的仓库；新 fork 读 README 和关键源码，更新的上游只看增量提交。
3. 写 `日报/<日期>.md`。
4. `node scripts/fork-radar/collect.mjs --mark`：记录分析位置，第二天只看新增。

源码浅克隆到仓库外的 `/Users/liubu/hx/3.GitHubProject/fork-radar/<仓库名>/`，与以前的调研放在一起。这些是不可信代码，只读，不执行。

## 定时运行（2026-11-30 用户选定：Will 自己的定时任务）

在 Will 中新建一个定时任务：

- 项目：SmartDD（`/Users/liubu/hx/4.uprxiao/SmartDD`）
- 频率：每天一次，建议 09:00
- 执行器：Claude Code 或 Codex
- 权限档位：需要执行 `node`、`gh`、`git clone` 并写入文件。无人值守时，“请求批准”档会卡在审批上，所以建议用“完全访问”；提示词已规定只写 `docs/fork雷达/`。
- 内容：`按 docs/fork雷达/每日分析提示词.md 执行今天的 fork 雷达分析。`

这也是 M16 定时任务的日常自测。如果某天没有生成日报，先看运行详情。
