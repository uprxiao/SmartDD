# DEV09 执行者B · 七项正式ID定向复验

冻结 manifest SHA-256 `4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2`（245+19路径全验）；DEV08 原红7项及旧报告 hash 逐一验证未改。实跑9/9独立断言（UI 5/5、memory3/3、group1/1）；原生/System/真实模型不计，完整正式用例通过 **0**。

| ID / 层级 | 本层真实结果 | 未覆盖/边界 |
|---|---|---|
| B027 · U/I/E | 技术 FAIL 与业务 PASS 分别显示准确维度状态、原证据ID和发现；真实 artifactQuality 与独立 review receipt 一致。（I（实际冻结生产服务、renderer、SQLite；模拟 M14 源）原红断言通过） | 未执行真实模型、实际独立原生任务/全功能四页签真实App与视觉。 |
| B028 · I/E | 生产 M14 projector 对原Task/Run/Turn显示具体命令、cwd、exitCode、文件变化、工具名/输入/输出；界面顺序交接单→本次原时间线→本次成果/复核；只读原任务导航，单尝试无额外 selector。（I（合成真实持久的普通payload，不执行命令）原红断言通过） | 真实 native 回合和操作、真实App路由跨页/权限、系统交互未证。 |
| B029 · I/E | 同原Task两次不同 Turn 单独读取，真实数据默认最新，选旧、翻页及清除查找，515条历史越500页后精确查得早条目且不混他Task/Turn；旧V1、原FAIL独立复核收据显示，artifactQuality=STALE、不增加派发。（I（实际生产服务/renderer/SQLite）缺失搜索、结果末段原红均通过） | M14数据为合成；真实模型返工/历史完整性、实际App未证。 |
| B047 · U/I/E | 生产 renderer/已注册控制器显示实际WorkRun、成员、artifact version/digest、evidence proof ID/digest等精确链。（I 来源显示原红复验通过；自动提炼未证） | 真实提炼及消费依赖 VerifiedMemoryAuthority；实际main/index BotMemoryService 未注入，测试给合成验证权威，不能冒充实际模型自动采集/使用或来源可证E。 |
| B049 · U/I/E | 生产共享提议→负责人发布；版本和批准类型，UI 精确显示原建议/私有 revision/Work proof 的祖先来源，实际服务回执一致。（I 原红断言复验通过） | 使用明确合成的来源/负责人人为权威；实际M14会话消费、真实负责人授权、自动提炼/消费待E。 |
| B052 · U/I/E/S | 真实内容字节及SQLite：stage/physical/SQL故障保留，confirmed-abort即清物理；模拟确认 aborted 后在物理清理前中断, recoverAborted 只删精确对象/stage，保留不符和未知字节，重复幂等；CAS/目录移动不丢 owner。（U/I 物理清理红缺口实测通过） | 进程崩溃切点为私有 SQLite 接缝模拟；真实App异常/移目录重启及S未执行。 |
| B030 · I/E | 真实 groupService 和 AgentStore：W1受理冻结A后当前成员A修订+换负责人B，W1新一次补充到原A Task 的新Turn且沿用冻结原A binding/revision；W2对B同原Task；原请求键重试不重复，2 Tasks/2 WorkRuns/4 turns；两Scope独立、W1暂停不变。（I 实际受理后原负责人准确原回合输入断言通过） | 原生身份/turn为明确合成，实际 AgentTaskService 未安装驱动；真实模型和普通问题仍缺原生产运行渠道，不能算E。 |

原始逐次 runner 退出/断言、证据及旧红 hash 见同目录 `DEV09-B-retest-coverage.json`；原数据均为私有合成。
