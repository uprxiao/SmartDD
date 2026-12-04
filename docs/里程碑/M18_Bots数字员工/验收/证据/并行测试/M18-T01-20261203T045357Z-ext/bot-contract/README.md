# M18 Bot 上层复用、扩展性和持久化边界专项（前置技研候选，2026-12-03）

## 结论和实验层级

**本组支持继续设计「Bot 是上层入口；WorkflowRun 是唯一工作流宿主对象」；不支持将 Bot 做成另一套执行引擎或把研发经理写死。** 实际完成 20 个 SQLite 合同判据，两次运行各 20/20；另有 7 个本地 Home 文件/SQLite 创建恢复判据，两次各 7/7。前者实际应用项目当前 43 个生产迁移 SQL 及真实迁移函数（仅替换 Vite 原始文件载入入口后 TS 编译，以运行时兼容的 Electron Node 模式执行），增量安装**最小 M17 研究合同与 M18 研究合同**，使用全部合成数据。两者为技术候选、没有正式产品 Bot/WorkflowRun、没有真实 App/原生模型、没有日常用户 DB、没有正式迁移或付费调用。实际 SQL 成功并不证明未来 M17/M18 生产 DDL/IPC 已冻结。

基线实际 git HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，branch `feature/0.1.8`；M17 R0.5/T0.18（历史快照固定）和 F40 Bot 初稿、当前用户扩展性方向。独立源定位见 [source-audit.json](source-audit.json)：本地 16 文件、Orca 7 pinned Git blob，共 46 个行段 SHA；Orca 实际本地 HEAD 已变化，**使用用户前期指定参考版本 1a23c997a27964bbf5d9e5db3db02d7454938343 的本地 Git 对象**，不执行其脚本或工具。生产源码未改。

## 1. 现有底座复用点与边界

|能力|实际定位（行号/全文 SHA 见 source-audit）|WillYou 设计含义|
|---|---|---|
|Agent 接受入口|src/main/core/agent/agent-task-service.ts:223–248、322–359、546–568；agent-store.ts:420–439|现有宿主输入保留可信 source 并且不授予新真人授权；M16 ledger/turn 单库同事务接受后才 kick；AgentStore.acceptTurn 同 task+clientInputId 返回原收据，**此分支未比较请求正文摘要**。M18 的业务幂等需先经过 M17 origin + request key + intent digest，不能将现有重复输入原语当成完整业务重复鉴定。|
|Agent 实际执行与恢复|agent-run-service.ts:531–575、755–789；agent-store.ts:871–892；task-coordination.ts:1–13|原生运行、结果、资源仍由同底座管理；孤儿恢复未知不等于任务未执行，不能由 Bot 自动重发。M17 业务运行/关卡与原生 Run 分开。|
|Agent 来源归属|drizzle/0037_agent_workspace.sql:110–125|agent_turns 的 source_kind 当前只有 user/delegation/notification/system 并且 UNIQUE(task_id,client_input_id)。建议 BotId/Revision/Binding/Origin 独立保存在 M17 WorkflowRun 的上层归属；不冒充 user，不为 Bot 复制 Agent 运行。|
|Skill 能力与实际 Profile|src/main/core/capabilities/capability-registry.ts:162–175、skill-projection.ts:16–65、capability-service.ts:27–41/183–213|现有 selected(projectRoot)/prepare 是注册与投影原语，不已具备 Bot/节点排他隔离。继承 M17 R12 具体 Skill 来源/版本/hash、同名/缺失/强规则、profile 实际回执和权限校验。Bot 专有与项目 Skill 可显式引用，不能暗中加载全部或扩大目录/权限。|
|定时与持久归属|src/main/core/schedules/store.ts:75–108、110–114；service.ts:361–382、457–474|M16 现有 occurrence key、revision、合规 Profile/项目重新核对、accept/reconcile。以后已获准触发调用同一 M17 业务启动合同而非 Bot 内 timer，首期调度/外部渠道须另行评审。|
|DB 迁移|migrations.ts:23–32/58–108；managed-client.ts:20–70；migration-coordinator.ts:13–28/60–67|现有真实 preflight/水位/备份维护门/回执事务。增量迁移复用，而非 Bot 独有 database engine。老连接仍可能写兼容 schema，必须真实维护资格/排空；本次未调用 managed-client 或 actual migration coordinator。|

参考 Orca pinned 源：`src/shared/bots/bot-record-schemas.ts` 持久 Bot identity/host/稳定 folder、`bot-templates.ts` 独立目录、`bot-template-create.ts` 创建时按 owner review 的 seed 处理模板；`bot-home.ts` 拆分 SOUL/MEMORY；`bot-preamble.ts` 区分长期记忆与当前任务状态、记忆为参考；`bot-package-apply.ts` 文件/配置/默认 paused schedule 以及部分创建失败清理。仅借鉴**对象分层、模板/身份和实际能力分离**；不复制固定 agent 默认、外部操作工具、上游脚本、MCP或触发授权，不直接沿用 delete-on-failure 清理业务历史。其 BotGroupRuntime 是后续不同抽象，不用它替代 M17 工作流。

## 2. 候选对象/启动合同（不是生产 DDL）

- 模板 identity seed/revision ≠ Bot identity/revision ≠ Team/Workflow 的 immutable revision。BotRevision 的绑定行、项目范围、Skill 允许引用在一次事务创建并 seal；更新成新 revision，不改历史。Workflow 与 Team revision 只拥有一处记录，多个 BotBinding 通过 FK 指向，不复制执行图、队列、账号/凭据。Bind 明确 id + revision，不能依显示名/最新版本自动替换。是否允许旧配置启动要按已确认 revision 和当前 Profile/Skill/授权可用性预检（本候选允许显式保存的旧 definition revision；若实际 profile/skill 已变则阻塞）。正式规则以 M17/M18 评审为准。
- Bot 一次任务的传递内容仅结构化 intent：`requestId, workflowId+revision, teamId+revision, botRevision, bindingId, projectId, goal, selectedOptional[{id,revision,reason}]`。可信上下文由 host 提供 `originKind, originId`，不能由 Agent 文本/记忆自称。普通手动启动与 Bot 都进入同一候选 launch()；Bot 仅附加身份/版本/Binding 和真实 host 项目/skill scope 校验。Host grant 独立于 Bot 可调用目录，在同一事务实际确认。
- M17 合同最低 fixture 将定义/队伍/真实查到的 profile & skill 引用/授权摘要/目标/project/来源冻结到同一个 Run，与唯一 operation 和 BotRunRef 同一事务提交，随后由宿主 driver pump。重复同键同摘要只返回原 Run，异摘要拒绝。Bot 不是 Worker，也不复用 Bot 对话为研发或独立评审；候选 chatProfile 与队伍角色实际 workerProfile 有意不同。
- Bot 状态 stop/disable/archive 仅阻止新 Bot launch，本候选不直接取消 accepted/running/unknown M17 Run；旧归属和读取历史保留，原请求重放不产生新派发。显式用户暂停/停止走 M17 运行控制（本组无 Agent run）。若用户撤销权限或资源不合规，后续 Work/Attempt 仍需 M17 当前权限预检，不因冻结曾授权摘要永久授权。
- M18 candidate 没有 workflow node/assembly scheduler/Agent native driver/质量 Gate，也没有新的定时器；`m17c_host_operation` 只用来观察上层已接受/一次 claim/未获回执 unknown/reconcile，均为合成工作记录，不表示真正 worker/native 受理。生产仍需 M17 的真实 task/attempt/receipt/owner 生命周期、证据判定和复用测试。Receipt 的 trustedHost Boolean 是测试专用权威入口占位，不能作为真实 IPC 安全证明。
- 长期记忆只作资料，另表/归属；host grant 不是从 notes 推导。候选用 DB note/固定文件，不承诺记忆全文业务规则、文件编辑/认领/跨进程隔离已实现。

## 3. 实际 SQLite 合同判据

[contract-probe.cjs](contract-probe.cjs) + [最小 M17 fixture](m17-contract-fixture.sql) + [M18 candidate](m18-contract-candidate.sql)；[第一次](result-001.json)、[第二次](result-002.json)完整 JSON 及 stdout/stderr/exit。初始普通 Node v22 ABI127 无法载入当前 Electron ABI146 的 better-sqlite3，未重编依赖；使用既有项目 Electron Node mode，实际 Node24.19.0/ABI146、SQLite3.53.2，两个正常退出。不打开 App 窗口。

|编号|实测行为|结果|
|---|---|---|
|BC01–03|真实迁移 runner + 43 SQL、新私有 DB 种旧 M13 registry/profile、M14 task/turn/队列/委派、M16 plan/occurrence/unknown；M17候选第44、M18候选第45；真实 recordCommit 注入失败回滚 DDL+ledger 不落地，再成功；旧43/44 migration ledger拒绝45；FK 0、integrity ok|3/3；旧全部 schema/行及 M17 fixture 保留；未知旧结果仍 unknown。|
|BC04–06|两 Bot 各两工作流绑定（评审/文档/资料摘要），共享单个评审定义 revision 但不同 Team；既有 manual 与 Bot 走同一候选 launch，实际配置快照；主方法与有依据可选方法|3/3；实际4 bindings，评审定义1份；Chat profile 与 worker profile 分离；两个来源的独立Run。|
|BC07–11|未绑定流程/错 revision/错 Team；Bot scope 与 host grant 分离；未声明/无理由/无授权条件 Skill；记忆、未知字段或其他 Bot binding 不产生权限；实际 fixture Profile revision/Skill availability 变化阻塞不自动换人|5/5；无非法 Run；旧 snapshot 保留。|
|BC12–16|事务 before-commit 注入失败；同 key 重放/冲突；**两个真实 OS 进程并发 SQLite 同一请求**只一个新 Run/operation；关闭重开未派可 claim 一次；已派未核实回执 unknown 不自动重发，只有匹配 fixture host receipt 才 reconcile|5/5；真实两个 child 退出0；任意 Bot 报告/错 run/冲突 receipt 拒绝。|
|BC17–20|模板及 workflow 新修订不暗改、显式 BotRevision 更新与 Team/Profile 更新仅新运行；旧修订被 seal 禁改/追加；disable/archive 不终止原运行及其他 Bot；关闭重开归属/真实旧行|4/4；最终12个 fixture WorkflowRun = 12个 host operation（Bot8+3，manual1），历史冻结 SHA 保持，foreign_key_check无冲突。|

两次 result 的所有 check 证据逐值一致，只有 BC01 oldRowsDigest 因各自实际私有运行目录路径不同而合理不同；每轮内前后实际旧行 digest 精确一致。归一化的独立复验见 [repeatability.json](repeatability.json)，并非任意忽略差异。实际原生应用或 M17 正式业务 Run 未执行，不能提高正式业务通过数。

## 4. Bot Home 创建与文件/SQLite 双介质恢复（独立补实验）

[home-probe.py](home-probe.py) / [第一次](home-result-001.json) / [第二次](home-result-002.json)。固定稳定 Bot ID 路径、确认 identity seed 的 SOUL.md、空 MEMORY.md、owner/template revision + SHA manifest；在一次独立 staging/creation intent 中先验证内容，才同一文件系统 rename 和数据库 active。**DB 与文件系统不是同一个事务**，候选以 journal 明确 prepared/active/blocked/archived，重新打开只在原 ownership/完整内容 SHA 一致时续接。没有调用上游 Home 工具或访问真实用户文件；不把这一额外候选定为唯一生产存储选择。

|编号|实测行为|
|---|---|
|BH01|journal 只有 prepared 不能冒充 active；同 intent 重放抵消、异 intent 拒绝。|
|BH02|真实文件 rename 完成后注入 DB 未激活的断点（不是系统断电）；保存 prepared。|
|BH03|真实关闭重开 DB 核目标文件 hash 后续接到 active，同 Bot 只一目录；第二个 Bot 独立身份/空记忆。|
|BH04|模板修订候选变化不修改原 Home seed。|
|BH05|stage 文件内容失配 blocked，保留现场，不直接清理或创建 active。|
|BH06|编辑后的 active MEMORY 文件没有被确认新版本时阻塞启动；以前冻结 snapshot 与另一个 Bot 不受影响。特殊记忆文本不授权。|
|BH07|归档阻止新启动，Home 内容保持。|

两次 7/7，JSON 完全字节相同。Home probe 是同一文件系统、单 owner 的隔离候选，实际 DB reopen 和文件 rename/write；没有真实多进程 Home owner、系统断电/fsync directory、完整显式编辑/恢复/迁移/授权机制，不保证跨介质完整原子性或真实系统安全性。若产品选其他持久化权威模型/正式 Home schema，重验这些业务边界，而不是复用本实验具体目录/字段。

## 5. 尚需真实正式实现/验证

- 真实 M17 通用 WorkflowRun/资源 owner/权限、真实模型与实际 profile revision/Skill 包/授权消费、会话 resume/gate/evidence。Bot 来源端到端 IPC 及可信 actor/caller 鉴权（不能用本实验 test Boolean）、事件路由、任务进度/待人/结果查看、独立聊天会话和 memory/范畴。
- M18 正式需求评审确定 Bot 生命周期、原项目授权、版本编辑/回滚边界及模板安装与撤销、是否公开 Home 编辑入口、跨介质恢复/兼容迁移方案。默认 Bot/模板不自动执行业务、不分享凭据、不绕过项目授权。真实 M14/M16 旧入口、Profile 切换/失效/新旧进程迁移、Agent 任务排空、宿主正常/异常退出、打包 App 五类（单元/集成/UI/系统/真实行为）分别核验。已有合成旧行不等同已使用的真实用户 DB 或旧入口回归。
- 模板导入分享、外部渠道/事件/定时、复杂 Bot Groups、跨设备同步、长期身份权限、直接应用操作协议等需后续范围评审。本次不新增执行器，不真实发布/发送。

## 6. 复现和证据

`replay.sh <SmartDD工作树>` 在隔离私有新目录执行实际合同与 Home 候选、比较规范化结果和 Home JSON；不访问模型、不改工作树、真实旧数据或用户 Home。源定位审计脚本读指定 pinned Orca 对象；repo 文档可能新版归档，source-audit.json 保留检查当时整文件/行段 hash。两轮测试私有子进程已退出，运行目录/数据库/临时文件均清理，保留源/结果/manifest。见 [cleanup.json](cleanup.json)。
