# D12 A/B 实际 M14 委派记录与候选结构化复核账桥接

2026-12-04 11:45 UTC+8 / macOS arm64 / feature/0.1.8 / HEAD ae18e0007ae7474ff4484d89aabf754c021f0f9c。本组 1/1、退出码 0，2.09s。依据 R0.11 R07/08/28/29、R0.6 BOT-26。复用已经通过的 A/B sibling probe 的真实服务和 fixture，不重新统计旧 regression；只计独立 bridge 候选组。未编写或修改生产 schema/接口，未调用外部模型，未访问日常数据或项目。

## 实验材料与层级

- M14 实际 AgentTask/AgentRun/DelegationService/AgentStore，实际 bundled migrations 及 in-memory SQLite。两同 Profile/model fixture driver；独立 task/binding/nativeId，A/B 各两个不同 attempt。两人的重做保持各自原 binding/nativeId，新 run/turn/attempt 可追踪。DB SELECT 实际联结 agent_delegations、agent_delegation_attempts、agent_turns、capability_runs、agent_bindings 且核 child task 与 confirmed native binding、终态及通知。
- 独立 on-disk SQLite 候选账 (WAL)，事务记录 work、每版 artifact bytes/sha256/producer receipt、绑定 review attempt、typed verdict 与 approval。实际生成两份私有文件，真实读取文件 bytes、SHA 计算；候选内保存 BLOB 并复核 SHA。A/B 项目 Bot 实例身份是合成固定 fixture。typed verdict 由测试显式输入，不通过解析普通 summary，也不假定模型返回可信字段。fixture 用根任务 M14 接口调度，测试把实际观测的 reviewer attempt 向候选账绑定；没有自动生产 planner/校验入口。
- 独立账与实际 host DB 尚非生产同库/原子事件桥；关闭重开仅候选账，真实 host 未故障重启。跨 DB crash、未知 read/after-commit replay、实时 withdrawal/authorization、实际模型工具约束及生产同步仍待实现验证。没有证明任何模型 source authority；本次 native session ID 是 driver double，实际数据库绑定与收据保存是真实代码行为。

## 观察

| 判据 | 结果 |
|---|---|
| M14 B V1 result transport completed（summary 含 FAIL）与没有 typed verdict | A 交付关闭；显式 typed FAIL → rework，A 仍不能交付。 |
| 同键同输入 | duplicate true，不增加 verdict；同键改为 PASS/异 issues 拒绝，不改状态。 |
| 候选账重开 | SQLite 真 close/reopen 后保持 rework。 |
| A 真实 V2 attempt、不同内容 SHA-256 | 新版本，状态 await_review；旧 V1 PASS 即使使用新 idempotency key 仍拒绝，当前 A 不能交付。 |
| B 新 review attempt、同独立 binding/native session、V2 | B 普通 PASS 文本且原生 completed 不足以释放 A。 |
| 错 nativeId、旧 B attempt、错误 V1 digest、A 自审 | 逐项拒绝；不能登记有效 V2 approval。 |
| B exact V2 typed PASS（已登记当前 reviewer attempt + 当前真实 receipt + exact SHA + 正确 actor） | 状态 reviewed，重复同键不新增记录，异内容冲突拒绝。B 不能代 A 交付；只有当前 A producer receipt 完成后允许交付；最终 delivered V2、总2条 verdict、仅1条 V2 approval。 |

run.log 中 D12_BRIDGE_FACTS 记录全部真实 fixture receipt 和摘要、结构化结果；D12_A_B_FACTS 记录现有 M14 原样普通结果（FAIL 与 PASS 均 completed）。无外部请求、未产生真实业务成果。实际 test 源和运行命令可重现；在隔离目录按绝对路径准备 root/node_modules 软链，运行 command.sh。测试资源退出并清理私有工程/SQLite。

结论：可以基于现有 M14 引用绑定建立独立、最小的 structured review contract，而不需要把普通 delegation 扩为递归或新增完整 workflow engine。该候选可行性通过，不代表现行 WillYou 已具备门禁。正式前仍需处理实际 host transaction/receipt 接线、Bot 配置修订/权威授权、跨工作及异常恢复，以及真实 native provider B 读取冻结成果与完整接力。
