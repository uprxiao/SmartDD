# Bot B0.7 — 配置与协作保障（D11 / M17 R0.11，2026-12-04）

**评审入口：** [Bot 模板／团队模板](http://127.0.0.1:5179/?preview=m17) · [项目团队群](http://127.0.0.1:5179/?preview=m18) · [浅色](http://127.0.0.1:5179/?preview=m17&theme=light)。

本期以一个 Bot 产品提供体验，M17 不是独立编排产品；原任务自然语言委派保留，定制编排不在本期。需求以 [M17 R0.11](../需求.md) 和 [M18 R0.6](../../M18_Bots数字员工/需求.md) 为准，以下仅记录原型增量。

| 页面／需求 | P1.1 → Bot B0.7 | 页面状态证据 |
| --- | --- | --- |
| Bot 基本信息 BOT-03 | 默认字头像、颜色选择及本地图片上传；「擅长的工作」标签可以搜索、添加自定义工作类型及移除，团队模板和添加成员可以用工作类型筛选。 | [头像](截图/Bot-B0.7/02-avatar-upload.png)、[新增类型](截图/Bot-B0.7/06-custom-work-type.png)、[筛选](截图/Bot-B0.7/08-team-template-custom-type.png) |
| 模板编辑 BOT-02/03/26 | 只保留基本信息、身份与职责、工作规范、模型与 Skills；全局 SOP 不配置具体复核者。新成员/新团队不继承另一项目的绑定。 | [全局 SOP](截图/Bot-B0.7/03-global-sop-no-review-target.png)、[新团队](截图/Bot-B0.7/18-new-official-team-no-reviewer.png) |
| 项目成员 BOT-07/26、R07/08 | 工作规范中启用「提交成果必须由另一位 Bot 复核」，选同团队实际实例，排除自己；同名实例有 ID 尾缀；不提供模型/级别筛选或抽象评审角色。工作规则展示实际关系。 | [指定实例](截图/Bot-B0.7/03-policy-specific-bot.png)、[同名区分](截图/Bot-B0.7/01-duplicate-options-distinct.png) |
| 版本 BOT-25 | 保留 vN、时间至秒、实例落后量、差异预览/手动升级；项目复核关系与私有记忆不被模板升级覆盖。 | [升级保留配置](截图/Bot-B0.7/12-upgrade-keeps-review-binding.png)、[实例历史](截图/Bot-B0.7/14-upgraded-instance-history.png) |
| 执行 R01/02/07/08、BOT-26/27 | 负责人派给 A，宿主落实具体 B 的独立复核；失败返回 A 产生新版，B 复核最新版本，通过且宿主门禁满足后 A 正式交付，B 不递归触发自己的复核。 | [群原型](../../M18_Bots数字员工/原型/原型说明与变更.md) |

**操作路线：** 全局 Bot → 新建/编辑模板，配置头像与自定义工作类型，观察模板无复核选择入口；进入项目团队 → 编辑成员 → 工作规范，选另一实际成员作复核人并保存，查看团队工作规则；编辑模板产生新版后核对实例版本差异及手动升级。

**源码、历史、边界：** 共用 `prototypes/m6-codex`，`ProjectTeamPreview.jsx`、`project-bot-model.mjs`、`project-team-model.mjs`、`project-group-model.mjs`、`M17OrchestrationPreview.jsx`、`m17-config.mjs`、`m17-model.mjs`、`project-team.css`。上一轮 [P1.1/B0.6](历史/原型说明与变更_P1.1_20261204.md) 与 [可恢复源码增量](历史/D10_P1.1_B0.6_源码增量.patch) 保留；legacy=1 仅历史回放。

[本轮验证、截图 SHA 与可恢复源补丁](../验收/证据/Bot-B0.7_D11_20261204/README.md)。截图为合成预览实际截图；所有身份、文件、模型、项目与执行数据为样例、刷新重置，不启动真实 Agent、不读取实际项目数据、不代表生产门禁或验收通过。尚未授权正式开发。
