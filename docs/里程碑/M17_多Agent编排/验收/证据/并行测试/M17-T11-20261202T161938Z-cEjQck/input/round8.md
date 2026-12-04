# M17 第八轮前置实验与结果（2026-12-03）

**依据：** R0.3 / T0.10 / A0.9，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`、分支 `feature/0.1.8`。R5 conditional 和 R7 两套私有补丁均为未选择候选；本轮三组隔离（终端、Git、协调联合），零额外真实模型消耗，不改生产与原型，不使用日常数据。参见 [冻结输入](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T10-20261202T160722Z-oTfJ1l/轮次记录.json)、[清单](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/manifest.json)。不计正式用例通过。

## 1. 一般交互式 terminal 的真实本机证据（R7 T04）

隔离真实 PtyManager、AgentManualTerminals、macOS native identity helper、普通 zsh 及正常前台 job。无任意外部进程操作，未测试脱离/逃逸，未构造攻击或用猜测身份访问用户终端。

| 判据 | 结果 |
|---|---|
| T01 | 实际正常前台 job 与 shell 属于同一 controlling TTY/Session，但自身正常前台进程组不同。旧 root-pgrp helper 只覆盖 root group；把它当全 Session 证明的原断言真实失败。正常 job 完成后 exact job stopped，shell 仍活、owner held。 |
| T02 | 私有 shell 正常 logout、真实 PTY exit code 0、已观察的 exact root/job 停止、根组为空；此时不再具备稳定 live leader/TTY 观察前提，不能证明任意通用终端所有历史后代已退出；候选按 unknown 保留，W queued。**该项是缺项反证，不是终端释放通过。** |
| T03 | 两次独立 owned PTY live-scoped 观察只覆盖各自当下成员；不匹配的旧 birth 拒绝；不同运行复用 TTY 数值，不构成稳定身份。 |

新增的是私有只读观察原语，不改变 native helper 或 R5/R7 候选源码。仅能证明仍可核验的受控 live controlling-TTY 当前成员，不能将有限快照、当前成员名单、单组停止或 PTY exit receipt 作为整个 Session/all descendants 的完整证明。最终两轮 3/3（刻意过滤旧反证 1 项）；R7 候选对照 6/6，旧 PTY 与手动终端 5/5；批量核对全部 **26 个已观察**的实际精确出生身份 stopped（非通用完整后代证明）。[完整事实与范围](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/terminal/README.md)。

**决策边界：** 以当前可核实原语，不能一般性保证用户交互 Session 完全排空。不得把受控 group-only 夹具当通用产品模式；未知 owner 保持。D04 必须明确范围、等候/提示、可验证的工作副本隔离或另行受限终端合同、不静默强杀用户 shell、不以人工点击假造 native 退出。跨平台/全量实际生产 wiring 未完成。

## 2. 共享 Git 元数据双向 FIFO 与实际工作树服务

R7 反向缺项重新红测：真实 M17 active 时，后续 M14 worktree create 已真实落盘、workspace.ready；R7 单向 MetaLane 不阻塞。延续同一个 `r7_meta` / `r7_workflow_meta_wait` SQLite 候选账本，引入 W exclusive 与合法 metadata 写入同一顺序，实际 queue/turn acceptance 同事务登记。最终同源两轮 2/2 Vitest（9 个 H 判据）；原组件 14/14。

| 判据 | 实际结果 |
|---|---|
| H01–H03 | 主树/linked worktree/alias common-dir 收敛；旧真实 metadata 作用及普通物理 owner 未收尾时 W1 等待；后续 M14 create/finalize/remove、M16 prepare/cleanup 和 W2 同 common FIFO，无提前实际作用。独立副本非 metadata 普通 turn、独立 repo 可继续；实际 W1 active、turn completed/模拟 exit 但 drain 不明时也不放行。 |
| H04–H05 | 实际 queue released、task/turn/run 身份和 terminal stopped/failed、drain 证据一致才释放 W1。真 finalize commit 已发生但 provenance/attempt/intent 回执未完成，后续继续等；create/remove/定时准备/清理经历真实物理作用前后持有至持久 ready/archive 回执。8 项 FIFO 实际完成（旧 create→W1→后 create/finalize/remove→M16 prepare/cleanup→W2）；保留用户样例主树及分支。 |
| H06–H07 | 真实 preflight 无作用与实际 add 后失回执分开；W terminal+exit 未排空与旧 metadata 已物理作用但回执未知，两方向均持有。真正 SQLite/原服务关闭重开，已有任务/收据、unknown、队列保留，无新派发，独立第三 repo 可继续。 |
| H08–H09 | 三真实 repo 私有工作树 teardown、原 HEAD/dirty 不变、FK 0、integrity ok；R7 老 wait 无统一 FIFO 序位真实迁移保守 unknown，绝不虚构历史顺序。 |

两次候选红保留：真实 fixture completed 后记录 `failed/EXIT_0` 与安全资源释放并不矛盾，不能因此谎称业务成功；另一次仅 turn completed 未实际关 idle session，资源不能释放。修正为显式真实 close、核对 terminal 事实（保留错误）、准确 queue/drain/receipt，不放宽证据。实际 GitWorkspaces.create/prepareWorktree/finalize/removeRegistered 和 ScheduleWorkspaces.prepare/cleanup、真实 ScheduleStore 及实际原 Git 命令均参与；Finalize 的合法 attempt/parent 行由私有夹具种入，**不是**完整 M14 delegate 调度链。native Agent/排空为夹具；单 host、有限队列；生产全入口、任意外部程序、长期公平、资源身份替换、完整恢复/授权清除、跨主机、实际模型仍未证。

[Git 详细记录](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/git/README.md)、[原反向红测](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/git/attempt-red/)；候选类 `meta-lane-r8.ts` 同源 [SHA/复验](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/git/repeatability.json)。

## 3. 同一候选建立合并证据及真实独立 Registry 管理

先将 R5、R7 terminal、R7 launch 三份原私有补丁先后应用于**同一份**冻结实际源，而非把多个独立实现的结果相加；三者直接应用成功。真实 PTY 候选原 6 项、预热候选原 8 项（含各组原缺项判据）在合并源码上重新执行。原 switching 24（挂实际候选，原预期不改）及 Skill projection 12 共 36/36。此组复用 Git 组最终 MetaLane 类**精确同字节 SHA**（`7ee89655485fcb666edbd9630edef49ac196330f5820f70e1d57d15820d05e8c`），general effect 不以“无 Git 命令”推导无作用。实际 CapabilityRegistryService、真实 production-style revoke/afterScan hook、真实 SkillProjectionService、真实 SQLite 与 link/exclude 文件、关联两个真实 repo 和 linked worktree。试验挂接/意图、batch 及 speculative meta 适配器仍是私有 test-local，不是生产 wiring。独立两轮最终 8/8（6 正向与保守，2 缺项对照）。

| 判据 | 真实观察 |
|---|---|
| C00 | **反证**：旧未挂 registry lifecycle 的真实 setManaged 回调，在 W active 后仍执行真实 link/exclude 撤销、placement 消失及配置标志更新，源与无关行保留；不同物理 worktree 同 common-dir。现有独立管理必须纳入资源合同。 |
| C01 | 同一候选实测真实已存在 PTY、普通 warm session、先到的 registry 实际 effect 已发生但回执未到，M17 与后续 registry action 排队，异 repo registry 可运行。旧管理回执完成后 W 获取 common lane 但物理队列仍被真实 terminal 与 warm 未排空占用；先后精确释放后 W active，晚到管理操作仍等。W 真实 completed/close、对应 queue released 和实际夹具 drain 回执后才运行晚到管理并真实更新配置；重复 operation 拒绝隐式重做。 |
| C02raw | **反证**：即使合并了 R7 terminal 与 launch 的物理根准入，linked worktree 预热仍能在同 common-dir W active 时触发实际 Skill 投射。不能以工作树路径不同推导 Git metadata 独立。 |
| C02a/C02b | 同一 r7_meta 候选 speculative adapter 已知投射意图先持有 common 资源再实际 resolver；W pending/active 时同 common 的新 speculative 未进入 resolver、不加队列，独立 repo 保留预热。相反，先到的 linked prewarm 回调真实投射完成但未返回时 W 保持等待；确切 callback receipt 返回后才交接，普通物理副本 owner 仍存在。 |
| C03 | 真实 registry hook 已 revoke link/placement 并修改真实 exclude，夹具故意丢回执，导致 registry managed flag 尚未更新。general effect 标 unknown，禁止重复操作及同 common W 派发；第二只读 SQLite 连接确认，独立 repo W 继续。记录半状态而非伪造原子完成。 |
| C04 | 两个独立项目已有实际投射，来源缺失是本轮确定夹具前置。独立 registry.scan/reconcile 需要两个真实 placement roots 的 common scope；候选同一事务登记全部、单一资源被 W 持有时两者都未获得资格，无提前一半执行；释放后统一取得，真实 scan 把两来源标 missing、清理真实 placement/exclude，保留用户行。仅验证已枚举的项目投射范围，未证明全球来源、非 Git 与动态范围。 |
| C05 | W 曾共同 meta held 但物理 queue 未启动，因为真实 terminal 持有。真实 cancelQueued/stop 后 task/turn/queue 证据均 canceled、原稳定 input key 一致、无 capability run、无 preparing/dispatch 事件，经候选原子明确 no_effect receipt 才释放；此前拒绝无证明释放，重复释放拒绝。仅鲜明未启动的确定夹具；未知、已有原生或已作用必须使用实际操作收据，不允许一律取消即释放。 |

首轮 004 仅 C00；005 三判据；006 各实际判据均留事实但 C04 teardown 因夹具本就删除源仍取 SHA 而失败，原失败和只读 DB 事实保留。修正清理记录允许明确缺失源，增强 drain 回执真实 callback 记录、换用 Git 组同源终版类，007/008 复跑7项，009/010 增明确取消释放判据后最终同源两轮8项。未改变测试期望掩盖失败。实际 native shell 的清理证据只在前已证明的受控 group-only 夹具中使用。所有 Worker/普通 Agent 是确定性 Driver；真实投射/registry 操作不是模型动作或正式 App；未证明普通 Agent 的任意 Git 操作、外部写入、全局 Skill 状态文件、更换 common-dir/live PTY、全场景多宿主与跨平台。MetaLane 和 terminal/launch 合并只是**一个私有候选**，非统一生产实现或已选 D04。

证据：[同源候选总事实](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/combined/attempt-010/checks.json)、[第二独立复验](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/combined/attempt-009/checks.json)、[cleanup 红测与事实](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/combined/attempt-006/vitest.txt)、[原相关回归](../验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/combined/attempt-003/vitest.txt)。

## 4. 专项逐项完成审计（开发前，不把 T 候选当正式验收）

以下根据现行 R0.3、T0.10 专项范围、八轮实际事实与未覆盖判据审计。测试次数不是用户可见功能条数；E06 明确后置。

| 专项 | 已有最高层级证据 | 尚未完成或不能推导 |
|---|---|---|
| E01 共享执行底座 | 实际宿主服务、旧 SQLite、统一私有候选、真 Git/PTy/管理写入和 FIFO；原生 Codex direct command 实测 | 全合法入口及生产 API、实际授权/所有原生 actor、通用终端证据；具体 R0.3 强制约束及 D04 兼容策略需决定 |
| E02 DAG/任务组 | 候选真实 SQLite 图校验、计划/确认/领取事务、真实依赖提交与 host 任务身份联合 | 实际工作流引擎、正式契约/多角色实际模型、生产全部企划与恢复路径 |
| E03 恢复/取消 | 私有实际 DB/服务重开、两向 metadata unknown、Electron/内核宿主 gate 原语、实际进程与有限 native 证明、明确未启动取消候选 | 真实通用 Terminal Session/所有后代、真实生产 App 崩溃/多宿主/全资源清理及未知处置，不可由 PID/age 或 UI 确认推导 |
| E04 Evidence | 固定 commit/真测试红绿/实际命令回执与缺证/旧证拒绝，截断、数值退出和版本/attempt/hash | 真正独立模型对同一版本评审、实际全量 Evidence/Gate 生产与权限、正式验收；不能按候选输出认定通过 |
| E05 模型与 Skills | 真 Codex/Claude Skill 消费及用量；实际 AGY 认证和目录但终态未知；原生命令边界、冻结与碰撞，合并候选真投射管理 | AGY 真实终态、最终官方 Skills 选择/许可/版本及完整模型消费/实际工具权限、严格身份和隔离；D04/D05 |
| E06 禅道 | R16 明确后置 | 不计首期缺陷，也不擅自开发 |
| E07 真实研发闭环 | 真实 Git/宿主测试/配置任务和候选完整单/多 Ticket+依赖/评审；真实模型 harness 离线准备已验证 | 真实模型单/多研发＋独立评审绑定版本（需追加授权），严格跨模型物理证明、正式 App 全流程 |
| E08 既有回归 | 多轮实际原 M14/M16/能力/旧组件；本轮合并源码后重复真实相关探针及定向 36/14/5 | 策略未选，不能把私有合并代码、test-local adapter 当全部生产接线；正式实现前后的完整回归与真正 App 仍需执行 |
| E09 配置及迁移 | 实际旧库迁移器、真实候选配置冻结/重开及联合 task、旧 metadata 顺序不可知保守迁移 | 正式 Team/Definition 服务、最终 DDL/全旧写者维护门、真实 UI/IPC/兼容升级 |
| E10 预检 | 实际 native 账号/目录/部分作用域、真实用量，实际 receipt 输入候选拒绝严身份不明/硬只读不足/配置变化等 | 不透明路由不能证明物理模型独立性，真实完整 profile/tool/审批/硬额度及官方模板默认、D04/D05 决定 |
| E11 Git | 实际提交/依赖/worktrees/冲突/真实准备清理、同 common 双向 FIFO、回执 lost/no-effect/unknown 与重开 | 真实完整 M17 Git production protocol、任意外部/Agent Git/所有写者、真实身份替换、恢复和正式 App；不将试验 teardown 当产品清理 |

本轮另计旧组件回归 55/55（36＋14＋5；有先前同类证据，不增加 A 用例数），R7 合并候选 6/8 条及 R7 终端复跑，不重复计通过数。一般交互 Session 缺项由实际普通 job-control 事实确认，不是靠重复 pgrp 测试可消除。真实模型追加调用需当次额度明确；AGY 原 unknown 不自动重试，严格身份不明不能自动降级。正式开发仍须需求/原型 P0.4、D04/D05 用户评审及明确授权，随后才实施生产、迁移和实际打包 App 用例。**正式 A 层通过 0。**

## 5. 待决定/不得自动替代

- **D04：** R5 实证全局 strict 与既有 M14 普通并行冲突。推荐 conditional 候选同根/同 common 指定资源协调、未知持有、通用终端无法证明时阻塞并提示；不静默杀用户 shell。选择全局 strict 需另改确认的旧规则。还需确定各类配额/预算、退出/清理、官方模板是否要求严格跨模型（不能由别名推定）等；未决不自动选。
- **D05：** 原限定实际测试调用额度已经用完。可建议 6 个新模型用户回合验证单/多 Ticket 与独立评审，加至多一次 AGY 新测试，总 7；或先 2 回合小范围；不自动重复未知操作，实际计费硬上限未经提供方证明。仅用户明确授权后才用隔离测试路由/账号，不接日常认证。现有实际模型回执不能替代 E07。
- 当前 R0.3 不变；T0.11/A0.10 均为前置候选。实验引出的决策和原型评审之后才有正式实现及验收授权。
