# M17 R6 跨组件联合候选实验（非正式开发与验收）

## 依据与实际边界

- 冻结源码 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，源于 R5 COORDFIX 的 **未选择** conditional 候选补丁（原样复制），生产输入哈希核对、实际 patch 回执及私有被调用服务的哈希均留存。
- 在独立 HOME/TMPDIR/cache、原生 Electron Node 环境中，以真实 `runBundledMigrations`、`AgentStore / AgentTaskService / AgentRunService / DelegationService / DirectoryQueue` 组合。R5 CONFIG candidate SQL 原样应用到真实 SQLite，复用其 preflight/start/role/team/member/graph/skill helpers，适配为离线 Codex profile/model fixture。R6 plan/step-ticket/test-receipt/gate 适配器也仅在测试文件内。
- 真实 Git 命令创建 5 个独立工作树和实际提交，A/B 独立、C 依赖 A+B，真实 Python 进程执行单一 3 文件断言。**不是**现成 GitWorkspaces 的生产级 worktree 创建/托管协议（该服务接入 DelegationService 构造，但 Git 动作由隔离实验宿主 CLI 明确执行），也不是正式研发模板全链路。没有使用 R4 E07 现成脚本，延续其真实目标提交/真实测试凭据约束。
- Worker 为确定性内存 DriverInstance，写文件由测试宿主夹具执行；没有 LLM 请求、真实模型身份、真实 OS 子孙进程或真实权限/Skill 装载认证。模拟 process/exit/drain 事件只证明真实服务的事件消费、记录与协调逻辑，不证明原生进程安全边界。WorkflowRun 状态及 Ticket 投影为候选适配器，不是现有产品能力。Gate 生产者仅为宿主夹具调用真实命令，不是已接入产品的通用可信宿主命令执行器。未验证跨模型、真正工作流调度器、恢复后自动接续、原生真实 drain、产品 IPC/UI、工作树权限隔离、App 重启/多进程和 Git 写锁竞争。

## 结果（同一联合场景 1 个测试，不是六条正式用例）

| 判据 | 实际结果 |
|---|---|
| X01 冻结配置、计划、绑定 | 同 operation key 返回原 Run，异参数拒绝；重复编号/悬空/环/越界文件名拒绝；相同计划重复取原行，异指令拒绝；真实修改 member revision 后 preflight 签名变化；旧 Run 调度仍使用冻结的 p1/profile/model |
| X02 宿主真实资源协调 | 旧 ordinary 实际服务运行持有同 A 根，A 候选排队、B 独立工作树派发；旧退出事件但 drain 未证实时不发 A；确认 drain 后 A/B 两个 FixtureDriver run 真正并发，实际 task/turn/run/queue 关联 |
| X02R 失败回滚 | C 依赖尚未进入自身工作树，真实 git ancestry exit 1；候选事务已调用真实 task 创建/claim，结果回滚；tasks、agent_tasks、turns、claims、queue、runs 数量逐一不变，驱动数不增。更新工作树基线后 C 才接受，重复点击原 receipt |
| X03 真实版本凭据 | A/B 分离提交合并，C 以 A+B 为基线，最后 fast-forward；原用户样例工作树 HEAD/dirty 内容不变；宿主 argv 固定真实测试红 exit 1／最终提交绿 exit 0；两个独立 SQLite command receipt，Gate 只读宿主 receipt/hash，旧版本、无 receipt、篡改 turn 摘要拒绝，重复 gate 返回原记录 |
| X04 保守重开 | 真实旧共享 owner 已取得资格但没有 run id 的持久化 unknown 情况；关闭连接与服务，重开 DB/服务，精确 Run/plan/task/turn/queue claim 保留，同 operation 再取原回执；未知旧 owner/同根新 ordinary/Workflow 均不派发，另一根仍能派发。候选状态人为置 unknown，未证明真实主进程崩溃/完整恢复状态机 |
| X05 清理 | 五个实验工作树逐一删除，原隔离主工作树状态未变；最终新 fixture driver 全部关闭，SQLite integrity_check=ok，取证时 foreign_key_check 为零。删除仅实验工作树，不是生产 unknown 清理策略 |

attempt-001 首版通过，但 Gate 尚消费直接传入证据对象，且依赖回滚没有验证全部真实表；未把此版当最终候选。attempt-002 改为读取宿主实测持久凭据，保留实际 red stderr 与真实 ancestry 失败，并核对回滚计数；attempt-003 使用完全相同最终源再次执行；均 1/1。重复性仅以同源、语义结果、固定三文件 stdout 摘要核对，不要求随机 UUID、绝对临时路径、Git 时间/commit、计划哈希一致。

## 证据入口

- `attempt-002/003/checks.json`、`stdout.txt`、`exit.txt`、`commands.json`、三份 `*.sqlite-facts.json`、`*.cleanup.json`，真实 SQLite 行快照包括冻结配置/计划/绑定/宿主执行记录、原工作流 claim、目录队列、unknown/reopen 数据。原始数据库仅私有现场，不纳入交付。
- `attempt-003/integrated.probe.test.ts`、`config-adapter.cjs`、`candidate-config.sql`、`coordination.config.mjs` 精确最终候选；`replay.sh <repo>` 从冻结 HEAD 独立复制重放，无需日常账户。环境与命令另存，全部文件 SHA256 见清单。
- 以上是「真实既有组件 + 隔离候选域适配 + 真实本地 Git/命令/SQLite」的联合契约证据；**不得**将它扩大为已选策略、生产 M17 实现或 A 层正式验收。
