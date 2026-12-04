# M17-T19-USAGE：本轮实际 native 回执的离线候选用量账

冻结合同 M17 T0.19 §3.4（R05/R06/R09/R18/R19）/A25（并关联 A27 实际使用量凭据），当前方案按 Codex 对同一 native thread+turn 匹配的最后一个 `tokenUsage.last` 记录，**不直接叠加累计 thread total**。没有启动模型或生产宿主。

## 来源与真实计量范围

直接只读归档的：
- M18-T02-20261203T070533Z-3b134a/bot-native/live-001、live-002 的 native-frames 与 host-db-facts：8+1 已完成真实回合，真实 M14 task/turn/runId 绑定（不是 M17 WorkflowRun）。
- M17-T19-20261203T070533Z-c5e497/flow-native/evidence 的 5 个 run-* 原生 rpc-redacted 及对应 summary：实际 thread/turn/terminal 状态匹配，按该轮非正式 flow candidate label 归组（不是生产 Run）。

合计 14 个已完成 native 回合、17 个实际来源文件，其原件 SHA 和 bytes 已对照各归档 group-manifest。result 内逐行保留原文件相对路径+SHA、原生帧下标+SHA、thread/turn、绑定事实和 native last 字段；原件仍存原证据目录、不复制改写。非运行/未发模型的 permission probe 不计回合。两组仅当前归档输入子集，不额外引入后续未冻结证据。

本候选归因 14 次最终匹配 last 样本 totalTokens 累计为 **184156**；同源实际观察到若干回合有两次 usage update，全部 last 样本之和/观察 thread 累计差值诊断为 **337226**。后者保留诊断、不再叠加到候选 last 账。这个差异说明最终 last 样本不能直接宣称整回合全部花费。native 字段（输入/输出/缓存读写/思考）分开保存，不重复相加这些交叠字段、金额始终 null；没有独立供应方计量/完整性/订单账单证明，不承诺整回合 token 全量或金额硬封顶。

## 实验和结果

以实际归档 thread/turn 的 fixture 发出绑定为 operation key，候选 Run 按上面的实际来源映射（M14 host run 或非正式 flow label），SQLite 保存一次 issuance、unknown/terminal、唯一 attribution 和冲突。真实原生回执静态验证于归档文件；到达顺序人为改排以测试迟到，不表示线上真实发生延迟。terminal 和 usage 都绑定且验证后才能单事务 terminal + attribution。测试先注册 unknown、真正原始事件后送、注入 before-commit rollback 并重新打开 DB，不由模型自述金额或结果构造 receipt。

| 编号 | 实际验证范围 |
| --- | --- |
| U01 | 14实际已完成 native thread/turn/终态与最后 last 样本对应，17原归档文件哈希核验 |
| U02 | 14 已发行 fixture 绑定重复登记不增加次数，全部 unknown 时计量 null 不是0 |
| U03 | terminal→usage 与 usage→terminal 两组迟到次序（fixture），尚未收齐不能记已知用量 |
| U04 | 真原件作为后到事件，实际 SQLite 注入 commit 前回滚、关闭重开；一次原子归因 |
| U05 | 14×2=28 个原生 terminal/usage 事件相同重复不增加归因，原计量保持 |
| U06 | 同键异值/跨 turn 负例是合成篡改；两种冲突独立保留、重复冲突不增加，不能覆盖真实原件 |
| U07 | 候选按 Run/已绑定 operation 幂等隔离，按各组核实际报告最后 last 样本和记录次数 |
| U08 | 配置下一派发次数达到门槛阻塞；明确以已知 native 最后 last 样本为计量口径，达到门槛阻塞；低于门槛只表示可考虑下一不同派发、不保证运行中 hard limit |
| U09 | 另一个私有 DB 只有 unknown 操作保持 null，次数仍可核而达限阻塞；未知计量或要求严格完整/硬额而不可验证时保守不派新；无严格预算可评估不同操作，绝非未知原操作重发授权 |

9/9 ×2，两轮 result 字节一致；独立 replay.sh 又两轮9/9并 cmp。候选 SQLite integrity_check ok、FK0，私有 DB/WAL/SHM 清理完成。没有新的原生命令/进程或真实模型请求。

仅证 SQLite 候选去重、冲突、两个迟到次序、原子归因、可明确判定的下一派发策略；归档事件绑定和授信白名单由 fixture 建立，不是实时 provider 鉴权/生产额度协调。真实长任务中停止与资源排空、严格 reservation、多宿主同步、供应方账单/完整 token 及真实成本上限、跨模型同一计量标准、正式账本/IPC/App 仍未验。配置硬金额无可信预留或完整计量时不能宣传金额硬封顶。**正式用例通过仍为0**。

独立复验：将该目录拷贝到新私有 /private/tmp/...，运行 `./replay.sh <SmartDD仓库根>`，只读原归档并自动清理新建私有试验 DB。
