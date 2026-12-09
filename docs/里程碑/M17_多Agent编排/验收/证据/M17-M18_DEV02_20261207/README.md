# DEV-02 Work / 需求确认 / 启动收据接口 U/I 与回归

日期：2026-12-07，macOS arm64，隔离源码、非打包 App。基准 e62c1a7f1，R1.0/T2.0/A2.0；沿用 DEV-00 B0.12 与 DEV-01 的原型／准备资产。源码按 HEAD 与 DEV-00 共享原型 overlay、[36 源码路径 patch](DEV02-source.patch.txt) 恢复，[最终路径/哈希](staged-source-files.json) 与暂存内容逐项字节比对一致。[原/最终隔离源与测试输出](archive-manifest.json) 仅规范化本机路径/终端颜色，保留原始、归档 SHA。

## 本单元生产接线

- 0046 八表及事务约束：例如 Work 原入口、独立不可变需求/真实附件字节、确认收据、来源原键、准备/接受/撤回/期限、唯一 WorkRun/快照、独立事件。现有任务入口核真实 M14 Task/project/dir；原 Task 删除前保护其 Work 历史。配置完整含未使用成员，项目规则实际字节与目录物理身份；仅展示变化不改变执行摘要。
- 信任边界为已核验的主视图 IPC。用户只能给出目标及原准备凭证，不能声明运行证据/授权/实际结果；无真实预检/计划适配器的生产实际分支拒绝正式受理。正向 WorkRun 事务在测试中通过显式 synthetic host authority 验证；未创建或运行模型。原生准备/计划真实 Tool、角色能力/许可、M14 正式执行交接与物理强制边界必须在 DEV-03/04 集成，不提前宣称验证。
- 本次需求上传字节单件 20 MB（同 M14 界限）、总计 80 MB，拒绝空/畸形/越界/摘要不符与跨 Work 复用；旧任务的原会话与资料仍留原入口。现有文件工作区的安全版本打开与原任务附件引用后续接线。启动准备默认宿主期限 15 分钟，全部原请求查询/撤回/受理共享有效期限判断，持续时钟采样与原时间高水位；回拨/重启时钟不可核时保守拒绝。
- 双连接复验本轮验证先后两个方向在原键收据层唯一；不把顺序交错测试冒充并发真实 App 竞争。所有正式用例仍未执行完整层级。

## 实测记录

| 批次 | 结果 |
| --- | --- |
| 初始 | 隔离 prepare exit 0；[初始 74/77](initial/vitest.json)，3 项夹具误查不存在的 agent_runs 表；核实际 M14 使用 capability_runs / agent_turns，修真正测试表及补两个 Work 合同、一个真实删除保护用例；保留 [初始错误](initial/tests.txt)。初次测试源码的 UUID 推断与隔离 pnpm launcher 失败亦保留。 |
| 最终 A | [213/213](A/result.json)：work-launch 29、configuration 9、team 10、原项目资源 27、原 AgentTask 138；与初始隔离源实际生产文件完全相同，只变两条测试文件；独立 Agent 等待进程退出。 |
| 最终 B | [84/84](B/result.json)：DB migrations 31、Agent workspace migration 5、mail identity 3、registered host 9、managed client 15、schedules workbench 1、project service 20。 |
| Mail 两条受影响迁移 | [2/2](mail-migration/result.json)，其余 130 条按测试筛选未执行（DEV-01 整套 132 已记录，仅对本单元的迁移后缀影响复验）；最初 sandbox-exec 地址拼写未启动测试，按 localhost-only 本机合成 SMTP 成功；无真实邮件账户或外部发送。 |
| Typecheck | [最终 node/web exit 0](typecheck.exit)。 |

最终本轮实际选中 **299/299**（213＋84＋2），不计筛掉的 130 项、初始 77 项或 DEV-01 的旧成绩。真实 SQLite/文件以及原生产 fail-closed 分支已核证，合成授权及原有 fixture driver 不是原生/系统/打包 App。M17 A2.0 108 条与 M18 A2.0 79 条仍未取得完整层级 PASS。
