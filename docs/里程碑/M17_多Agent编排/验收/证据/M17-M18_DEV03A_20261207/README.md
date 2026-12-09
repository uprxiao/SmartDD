# DEV-03A 动态计划/真实 M14 关联底座验证

2026-12-07，macOS arm64，隔离源码非真实 App。基准 e62c1a7f1，R1.0/T2.0/A2.0，B0.12 未改。复用 DEV-00 共享原型及 DEV-02 基线；[44 条最终路径](staged-source-files.json) 逐字节与独立冻结源和已暂存源码一致，[可恢复 patch](DEV03A-source.patch.txt)；[归档哈希](archive-manifest.json) 包含原始、路径脱敏及去 ANSI 后的实际报告 SHA。

- 0047 实际 4 表：原真实 M14 Task/Run/turn/binding 与成员执行角色关联，主持人实际来源、不可变 PlanRevision / 原 key / 诊断、当前候选与封存头、实际 Task/Ticket 合同。用户确认稿带机器验收 ID 和说明，纳入需求摘要，旧空草案可读但不能新确认；实际计划属于同一 Work，候选未受理不造正式 Run 或 Worker Task。
- 独立宿主结构验收：无固定任务数，一层组/入口/完成边界、真实依赖、产物与输入/验收引用、全部可定位诊断、路径范围、实际成员/角色/选定方法契约、规则具体审核者/维度/独立与前置、无环和可交付性；真实当前图封存与已受理状态同事务，并保留原真实负责人任务归属。计划修改保留已领取/未知/有事实节点的原合同，不通过改名/改目标掩盖原派发。
- 生产尚未接真实护航/准入/角色通道/能力强制约束，默认实际启动检查继续 fail-closed；结构校验成功不等于权限或运行证据。U/I 正向测试使用真实 AgentStore 与 SQLite 实际身份行，明确 synthetic current-native 回调、进程行及其他准入证据；未知节点的修订守卫使用受控 SQL 状态夹具。未实际调用 CLI/模型，不算原生/系统/App 通过。

| 验证 | 实况 |
| --- | --- |
| 私有准备 | prepare exit 0；[初测 90/90](initial/vitest.json)，新增 11 个计划例 + 既有配置/Work/迁移；不重复计数 |
| Agent A | [224/224](A/result.json)，plan 11、work 29、config 9、team 10、原项目资源 27、AgentTask 138 |
| Agent B | [84/84](B/result.json)，7 个迁移/项目/工作台文件 |
| 本机合成邮件迁移复验 | [选中 2/2](mail-migration/result.json)，130 条过滤未跑，非真实账号/外部发送 |
| 类型 | [node/web exit 0](typecheck.exit) |

本小单元实际选中 **310/310**（224＋84＋2），无失败；不重复计初测或过滤项；两测试执行者已等待进程终止。M17/M18 正式 A2.0 仍须补真实原生、执行、门禁、实际包及系统层。
