# M17 扩展性专项 P0.7 修正后的独立复验

## 证据层级与总结果

保持上一组 `flow-probe` P0.6 证据原样（其 manifest SHA256: `11236894f57bab9c7ead9ed06ba7cbb063d10caece7af0cbe8ffbcc6f2857175`）。本组单独冻结当前 P0.7 四个实际模块（m17-config.mjs、m17-model.mjs、m17-fixtures.mjs、m17-extension-fixtures.mjs）以及当时需求副本，逐字节核对冻结模块与复验结束时实际工作区一致。HEAD 仍为 0fb65a2cd972a753c5fe87bb8611605684d72bf7；这些原型未提交，不能以 HEAD 声称含本版。精确字节/哈希详见 frozen/、baseline.sha256.txt 及 frozen-worktree-witness.txt。

**18/18 组断言与实际观测匹配，0 个意外失败**：延续 6 个能力正向、3 个负向拒绝组，5 个 P0.6 反例现经 P0.7 独立复验得到修正，2 个新实际数据示例通过，2 个合成边界仍清楚保留。限定为合成状态机、配置和数据契约证据。本轮无生产真实宿主、真实模型、外部工具、实际数据迁移、正式权限、打包 App 验收。旧失败记录未删除；不能将限制复现或候选能力通过合计为正式质量验收数。

## 原 6 能力、3 拒绝组复验

复用原扩展性实验的数据定义（definitions.mjs），调用原样 P0.7 导出 API：
- EXT-01 独立只读普通代码质量评审（非安全漏洞利用），不依赖动态组/集成，两个不同成员、独立会话、同模型合成档位达标的评审同一版本，关卡后交付。
- EXT-03 非研发知识简报的两起点、合并、人工确认、写作、独立双复核、关卡、交付。
- EXT-04 非研发局部返工、已完成上游保持、受影响链旧证据失效、旧 Attempt 回执拒绝。
- EXT-05 未知回执须核实同 Attempt、暂停不派发新任务、另一 Run 不受取消影响。
- EXT-06 旧配置及定义版本冻结，新 Run 不共享会话/可变配置。
- EXT-09 非研发组人工替换有效 Ticket 清单、二次预检、确认、两分支并行与依赖成果汇合。
- EXT-02/07/08 复验评审独立性、选择条件、配置失效、强制只读、类型/版本污染、不合法图等拒绝路径。首期两个动态组依然拒绝。

## P0.6 五项反例的 P0.7 复验

| 项 | 当前实际观测 | 边界 |
| --- | --- | --- |
| EXT-10 草案领域耦合 | 未提供 examplePlans 的非研发卡片组只产生由名称/指令/验收构成的通用后备单项。显式将卡片清单作为定义数据，单/多选择都取得自有业务示例；官方研发 demoRuns 仍生成原订单例。 | 这只是合成示例/后备；真实任务清单必须由前置正式规划产物提供，不声称任意领域 AI 动态规划已通过。 |
| EXT-11 组条件 Skill 丢失 | 为组配置 why 和依据，三个 Ticket 二次预检均有同一 why/依据；两个先行及一个依赖 Ticket 的 actual 合成 Attempt 均继承该配置。 | 不声称真实 native loader、真实许可证/授权链。 |
| EXT-13 未知节点种类 | unknown kind 在 resolveConfig 时报错，newRun 以该配置启动抛错，不产生队列或合成 Worker。 | 新业务配置须复用已支持节点语义，不承诺自由注册未知执行语义。 |
| EXT-14 低层启动误用 | 缺必要 Skill 的 resolveConfig 错误冻结入 preflightErrors，newRun 以该配置抛错；省略 configuration 走默认解析也抛错。 | 合成构造器对真实 resolveConfig 输出的防误用，不是可信生产启动接口或权限边界；正式 Bot/用户走原子预检及授权。 |
| EXT-15 非 integration 评审 targetVersion | 正确当前合成收据 inspectGate 无错；直接替换 result/attempt.result targetVersion 后，通用关卡检出“评审不属于当前输入版本”。 | 人工注入合成坏状态仅用于防错判据，不是真实 UI 或业务攻击；正式证据校验、来源、主体和授权仍待。 |

## 两个当前实际新增数据示例

P0.7 当前 m17-extension-fixtures.mjs 的 extensionExamples() 直接提供 sample-review 与 sample-docs（均为自定义展示配置，不新增官方模板）。EXT-17 的普通质量评审由默认研发团队承接，单评审满足当前独立会话规则，确认消费固定 scope、关卡与报告通过。EXT-18 使用新增 doc-author 角色和文档交付团队；outline/terms 同时运行，write 等齐二者，再独立审校、关卡交付。两个样例对提示只读的非可信只读能力按合成提示预检后人工知悉，不冒称强制只读；无动态组/集成。输出迹见 results/p07Review-trace.json 与 p07Docs-trace.json。

## 保留边界

- EXT-12 fixtureSkills 仍是固定合成集合，新 Skill 名需真实宿主 Registry；试验中的内存添加仅说明集合判据，随即撤销，不属于正式安装或真实发现。
- EXT-16 outputArtifact 可省略的通用产物边界仍在；显式声明时通过 EXT-07 类型/版本检查。真实类型 schema、来源与执行凭据需在正式宿主层核实。
- 不以此验证 Bot 的长期身份、记忆、多人权限/团队真实隔离、外部触发、版本持久化。Bot binding 和真实执行入口另验。

## 复现入口

replay.sh /new/private/output-dir 从冻结源运行 probe.mjs，首先核对基线哈希且拒绝覆盖旧输出。只运行一个新复验轮次，结果、trace 及实际测试日志见 results/、replay.stdout.txt、replay.stderr.txt。无生产源修改；临时 Set 成员添加已撤销，无服务器、后台进程、真实数据或凭据。证据目录清单见 manifest.sha256.txt。
