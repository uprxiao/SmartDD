# Bot B0.10 · D18 前置验证证据

依据 M17 R0.14、M18 R0.11。2026-12-04。只读实际已配置 Agent/模型元数据；四次新隔离、非日常数据的原生 Claude 模型任务，原模型请求不重放，保留失败。研发真实模型回复、候选业务验证与合成原型分别归档，非正式生产验收。

- [逐次独立回执复核及脱敏扫描](verified-summary.json)：4/4 原生终态，2 次初始严格合同/夹具问题和 2 次独立补验严格正向；6 个 Skill 主文＋各自附属实际读取；所有原进程组停止。
- [初始实际 Profile/模型配置元数据](initial/profile-inventory.json)、[真实目录](initial/current-catalogs.json)。GLM 两个目录条目不可用、无已选 Agent；DeepSeek 显示 DeepSeek-V4.1-Flash、实际 ID deepseek-flash。
- [Opus 初次](initial/opus/result.json)、[Opus 独立补验](supplement/opus/result.json)；[Flash 初次](initial/flash/result.json)、[Flash 独立补验](supplement/flash/result.json)。每次 preflight、issued、实际原生脱敏事件、trace、prompt 与结果保留同目录；研究候选包版本来源为 D15 实际完整包，未复制任何日常凭据/会话目录。
- [全模型原型回归](prototype/full-model-regression.log.txt)、[首轮合成红](prototype/initial-red.log.txt)、[定向绿](prototype/current-bot-tests.log.txt)、[相关模块回归](prototype/regression.log.txt)、[原型构建](prototype/build.log.txt)、[真实浏览器合成 UI 两组](prototype/ui-results.json)。
- [增加第四轮 PASS 等边界前的绿测](prototype/pre-boundary-full-model-regression.log.txt)；最终定向 8/8、相关 71/71、全模型 674/674（仅测试边界增强，浏览器/构建使用同一应用源码）。
- [原文件树复用回归](prototype/native-tree-regression/results.json)（复用 [D13 原驱动](../Bot-B0.9_D13_20261204/ui/green/test.mjs)，1440×900 双主题计算样式 0 差异，实际目录/筛选/选中/双击均通过）：[深色原任务](prototype/native-tree-regression/dark-original.png) / [深色群](prototype/native-tree-regression/dark-group.png)，[浅色原任务](prototype/native-tree-regression/light-original.png) / [浅色群](prototype/native-tree-regression/light-group.png)。
- [Flash 备用模板](prototype/bot-library-dark.png)、[Opus 产品经理](prototype/opus-template-dark.png)、[团队执行限制](prototype/team-rules-light.png)、[负责人 SOP 限制](prototype/lead-limits-light.png)、[团队记忆停止使用](prototype/memory-withdraw-light.png)；1440×900 深色、980×760 浅色，均为合成浏览器预览。
- [B0.9→B0.10 源码差异](prototype/B0.10-source-increment.patch)、[变更前后 SHA](prototype/source-baseline.json)。历史 B0.9 原型不删除。
- [实验与结论](../../../技研/前置实验与结果_D18_20261204.md)。

`audit.py` 独立核真实事件、两轮判据、进程终止和本次授权环境凭据值及转义变体扫描，不发新模型请求。原始回执保留模型网关报告 offering 身份，不证明其隐藏物理 upstream；客户端费用均估算。
