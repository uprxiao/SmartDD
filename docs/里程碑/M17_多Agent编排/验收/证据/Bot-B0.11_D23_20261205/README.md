# B0.11 D23 官方内置范围确认：实际原型验证（2026-12-05）

依据当前 M17 R0.15、M18 R0.12；本轮只同步用户已确认的内置范围。八个旧成员只是当前原型候选，最终团队成员/模型/推理档位/Skills/内容及默认复核映射需在 [配置评审](../../../../M18_Bots数字员工/技研/内置研发团队配置评审.md) 冻结。本轮未启动模型、正式 App 或生产安装，不改变原 M14 布局、宿主规则或历史报告。

- [新旧源码及 SHA](source-baseline.json)、[相对原暂存 B0.10 的可恢复零上下文增量（需以精确基线使用 git apply --unidiff-zero，已验证逆向 check）](B0.11-source-increment.patch)：当前 Bot 库过滤唯一研发模板及其成员，旧模型/文档团队历史合成夹具仍保留；非研发 AI 草案改为可编辑自建草案，不再引用已撤下模板；没有提前设置新的项目默认复核映射。
- [范围与历史兼容模型测试](current-and-historical-scope-tests.log.txt) 33/33；[全量合成模型回归](full-model-regression-summary.log.txt) 675/675；[原型构建](build.log.txt) 成功（既有大 chunk 提示不是构建失败）。
- [隔离本机静态构建浏览器驱动](ui.mjs)、[结果](ui-results.json)：2/2 场景通过，无页面异常或外网请求。深色 1440×900 [官方 Bot 候选列表](official-bots-dark.png)、[唯一团队模板](official-team-dark.png)；浅色 1240×810 [项目选择器](project-team-picker-light.png)、[用户自建两成员团队](custom-team-light.png)。验证自建文档顾问仍可建立工作类型/模板、AI 草案与自建组队，不把这些用户自建内容计作官方；两个场景独立新浏览器上下文，合成数据刷新重置。
- [D15 归档许可证核对](license-audit.json)：26 个第三方冻结候选的 LICENSE SHA 均与归档源清单一致（15 PStack、11 Matt Pocock，MIT），另 1 个本地候选；仅核归档许可文字、NOTICE 和来源，不是最终包分发清单或实际安装/法律认证。

正式验收 A1.1 未执行；D18 B0.10 的既有测试结果与证据保持原样。
