# DEV07-fixes 正式复验 A：M17 A001–A019 缺项 + A094

- 合同：/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/M17-A2.0-contract.md SHA256 `6b4315b78ed6ac55d29319bc159f1e71dfb427ba5fa6539b349358e6d9597b50`。生产冻结 237 overlay + 19 角色/获批资产全 SHA 相符；整棵两私有/冻结 4714 entries，仅四个私有测试文件变化，无生产修改。冻结 manifest SHA `af8522ba4bcb99aa42650981f16ceba3c74265cf33e96f61f68d37c628a0a295`。
- 组B：19文件 / 408 子测；402绿，1原红，5 inherent skip（M14 P3 和 4 真 ACP opt-in）。该原红 public snapshot 被当 ActiveRun，私有改为真实 active + SQLite receipt 后同判据绿。原日志保留，不整组重跑。
- 独立补充：19 次选中测试结果，18绿/1初次夹具红（A019节点列表顺序），共18个不同测试最终绿。过滤未选中的旧测试不计跳过。A094 共6个测试，G1/G2共12个（A019额外封存前/重开）。
- 正式 ID 18：整例 PASS 1（仅 A094 替身结构 U/I），PARTIAL 16，BLOCKED 1（A018）。A012/A013 已有原组证据不重复核账。E/S 一律未执行；只计明确本地 U/I 证据，实际 native/真实授权/真实 App 不用合成证明冒充。
- 关键缺项：A006 运行中重大业务变更正向合同未实现，当前受理后直接修订拒绝（正确安全护栏），尚无新确认版本并在同一 Work 触发计划修订/过期返工；另真实原生 readiness 预检/ACL 在 main 明确 fail-closed，A011 无真合法正向对照。A018 三真实独立负责人样本0。

## 原ID逐步骤（所有实际测试按同版，仅 exact 已绿标题引用）

### M17-A001 普通委派兼容、无新独立入口 · PARTIAL · I:PARTIAL/E:BLOCKED
原预期：原自然委派/工作区继续可用且产生真实 M14 Task，普通 O 不增加虚构 WorkRun/成员许可；无独立公共流库/编排器/固定启动模式；旧历史仍可查，一套执行器

- 1) 打开原普通 Task 并启用委派 — **PARTIAL**：真实 M14 Task/turn 由现有普通委派 fixture 初始化并保持，未用 Bot Work。未在打包 App 打开入口。（证据键：g1-a001, old-history-ui）
- 2) 用授权自然语言发两项独立协作，观察真实 child 回执与会话 — **PARTIAL**：原 M14 coordinator 实际建立两个不同 child Task、两委派/尝试行；同请求重复返回原 child。脚本 native 回调产生两个序号1结果，无真实模型自然语言决策。（证据键：g1-a001）
- 3) 查看 App 原入口、原工作区及已完成旧记录 — **PARTIAL**：原 turn 结束、原 item IDs 保持；既有 renderer 历史及原项目侧栏回归绿色（非打包 App）。（证据键：g1-a001, old-history-ui, old-side）
- 4) 检查新 Bot 场景的界面导航与运行真源 — **PARTIAL**：实际 bot_works/Run/actor/admissions 均为0；新 Bot 的原生入口与统一执行器无独立编排模式未经真实 App 导航。（证据键：g1-a001）
缺项：真实普通自然语言发起的两协作与真实 child 回执、完整 App 导航与工作区真源未执行。

### M17-A002 群普通问答与草案准备 · PARTIAL · U:PARTIAL/I:PARTIAL/E:BLOCKED
原预期：普通问答由负责人协调且无正式研发；明确新目标形成独立 Work 及负责人/专业准备会话，用户无需逐个找成员，内部有效交接可查；无正式 WorkRun/研发写入；草案取消历史保留、无假 Run；准备活动同受成员许可

- 1) 群中发普通问题，核负责人首先接收/答复 — **BLOCKED**：无已核真实负责人普通问答回执；生产 preparation 默认缺 readiness 即 blocked。（证据键：old-prep-negative）
- 2) 明确新研发工作，核真实负责人初步沟通后按需派产品经理准备需求/原型，成员未决项由负责人汇总向用户澄清/展示确认稿 — **PARTIAL**：明确草案原提交创建真实独立 Work；实际 preparation 服务在明确 synthetic proof 下仅有一个稳定负责人 Task/queued turn，未真实派产品经理或发生自然澄清。（证据键：g1-a002, old-group-draft, old-prep-positive）
- 3) 保持规格未确认，刷新查询 Work/计划/Task/Run 和 Git — **PARTIAL**：实际 SQLite 草案仍未确认，bot_plan_revisions/WorkRun/capability_runs=0；原生未运行。未对真实项目 Git 写入做系统验证。（证据键：g1-a002, old-no-confirm）
- 4) 取消另一未确认草案 — **PASS**：另一未确认草案取消后保留取消历史与第一草案独立，0正式 Run；已知历史重复取消幂等。（证据键：g1-a002, old-cancel）
缺项：真实负责人问答、实际产品经理准备、内部交接会话及真实 Git/权限证据仍缺。

### M17-A003 A 群确认并自主开工 · PARTIAL · I:PARTIAL/E:BLOCKED
原预期：确认前未受理，确认及预检后唯一正式 WorkRun、实际计划及自然委派；普通技术清单不重复问用户；群工作不新增普通侧栏会话，入口与同一执行账关联

- 1) 群可查看明确需求/原型/范围，点击确认稿 — **PARTIAL**：真实 Work 服务校验确认 revision/digest，保留附件原字节及历史，旧确认摘要拒绝；真实 renderer 控件经 synthetic RPC 精确发送，不是打包 App。（证据键：old-confirm, old-attach, old-render-confirm）
- 2) 负责人自然产出计划，等待 Host 真实预检/封存 — **PARTIAL**：真实计划接口拒未确认，合法候选提交后并不展开节点；封存与受理实际事务通过，但 native readiness 注入为 synthetic，并非真实负责人生成。（证据键：old-plan-preconfirm, old-single, old-accept）
- 3) 观察受理、首 Task、实际 M14 Run/队列和群侧栏 — **PARTIAL**：独立真实 preparation service 仅在 synthetic proof 下建立稳定待发 M14 Task；受理账唯一 WorkRun、snapshot/原事件，缺正式实际 Run/队列/UI。（证据键：old-prep-positive, old-accept, old-prep-negative）
- 4) 核原确认、计划、WorkRun 与来源 — **PARTIAL**：真实 SQLite 核 requirement revision、plan、全 Team snapshot 和原来源；实际 plan 一经封存复用原 Task 绑定；原 M14 native 身份为替身。（证据键：old-accept, old-single）
缺项：App 原生确认后的实际首 Task 执行、真实计划预检/权限、自然委派、群侧栏投影及避免重复询问未验证。

### M17-A004 B 原任务转团队 · PARTIAL · U:PARTIAL/I:PARTIAL/E:BLOCKED
原预期：原 Task ID/历史不被复制/删除；未确认无正式研发写；受理后执行所有权合法交接，群与原 Task 聚焦同一 Work/Run/证据，不发第二份委派或重建工作区

- 1) 在原 T 使用交给团队入口 — **PARTIAL**：实际原 M14 Task/project/dir 做来源创建独立 Work；外来源/错目录/重复 Work被拒，原 Task 保持。真实 UI 入口未操作。（证据键：old-scope, g1-a004）
- 2) 观察原用户输入及历史只读和负责人澄清 — **PARTIAL**：原 Task 用户 turn 和助手 item 原件读取并比对相同；同原 Task 绑定一次 pending preparation，无新 Task、无正式 Run。生产缺 proof 阻塞，正例是显式 synthetic readiness；准备绑定后原普通 submit 因所有权校验拒绝。（证据键：g1-a004, old-prep-negative）
- 3) 确认需求并实际受理 — **PARTIAL**：真实 Work 通用确认/受理事务已验证；但以这条原 T 身份继续真实自然澄清/受理/正式派发未执行，不将独立通用对照当原 T 已受理。（证据键：old-confirm, old-accept）
- 4) 从原 Task 与群切回同一工作并读取真实执行收据 — **PARTIAL**：按原 task origin 查实际 Work 和旧历史；另一原入口拒绝；真正群与原 Task 双入口聚焦同一正式 Run/证据未实测。（证据键：g1-a004, old-scope）
缺项：正式受理后原 Task 的实际运行所有权、群/Task同源导航和实际执行回执缺。

### M17-A005 简单及非修改型工作分流 · PARTIAL · I:PARTIAL/E:BLOCKED
原预期：非研发工作不强启完整研发链；未触发额外复核规则的非代码轻量工作可一人执行/验收，但仍保留验收、必要权限和版本，不假称独立审核；若有强制审核关系，不能简化跳过

- 1) 负责人明确范围和验证判据 — **PARTIAL**：真实计划校验包含具体可验收条件、单任务 scope；不通过数量强制流程；负责人自然判断未实测。（证据键：old-single, g1-a005）
- 2) 受理简单工作并自然选择实际成员/必要方法 — **PARTIAL**：单个文档 node 经真实计划服务受理，1实际尝试行，成员/方法为 fixture，非真实自然选择。（证据键：g1-a005, old-single）
- 3) 真实执行及自测/验收后交付 — **PARTIAL**：实际私有文件 artifact/ref 入库；必需验证和 terminal 前 deliveryReadiness=false，返回后true且无额外 reviewer；验证/终端证明 synthetic、非真实文档执行。（证据键：g1-a005）
- 4) 核跳过阶段的依据与必要门禁 — **PARTIAL**：确无强制审核时0 review receipts，仅一节点/attempt；对应强制审核的独立实际质量门和成员/维度同版已测，不能跳过。（证据键：g1-a005, old-review, old-mandatory）
缺项：纯概要问答真实流、获准真实文件工作和方法、自测及授权证据未执行。

### M17-A006 运行中业务变更与确认版本 · PARTIAL · U:PARTIAL/I:PARTIAL/E:BLOCKED
原预期：普通说明不暗改已封存图或授权；重大变更暂停相关新派发、需要新明确确认；新 revision 关联原历史并使相关成果过期；独立 Work 不停

- 1) 给当前工作普通补充说明 — **PARTIAL**：原已受理 W1 保留封存 plan/requirement；普通补充说明的真实当前对话未实测。（证据键：g1-a006-010）
- 2) 再提出改变范围/规格或授权的明确请求 — **BLOCKED**：真实 WorkService.reviseRequirement 对已 accepted/running Work 明确拒绝“不允许直接修订”。安全保护原授权通过，但正式的重大变更→暂停并提出新确认稿的正向路径在此冻结未提供。（证据键：g1-a006-010）
- 3) 核依赖/状态与旧确认稿 — **PARTIAL**：实际 SQL Work 和原计划完全不变；独立 W2 真实受理及显式 control 到 running，W1 能独立 pause，W3 仍可取消；authority synthetic。（证据键：g1-a006-010, old-control）
- 4) 有权用户确认新稿版本，观察新计划修订及返工 — **BLOCKED**：仅接受前 draft/confirmed 修订保留新旧稿及确认的通用合同已绿；真实运行中的新确认稿/新计划与涉及成果过期、返工的正向合同不能执行。（证据键：old-confirm, old-plan-revise）
缺项：重大运行中业务变更正向合同缺实现；不应以拒绝直接修改旧稿作为整条通过。新确认授权与原生运行也未执行。

### M17-A007 实际成员/角色候选与选择 · PARTIAL · U:PARTIAL/I:PARTIAL/E:BLOCKED
原预期：显式合法选择优先于默认；单尝试唯一实际实例，角色标签不赋权；不可用或必要能力未满足阻塞，无静默换人/降级；真实身份可追溯

- 1) 冻结 Team，负责人一次显式选 C、另一次无选择 — **PASS**：真实 Team 保存一个 author 默认；无显式选中用 A，明确理由时 C 才可替代，同名其他 role 不默默替代。真实候选已测试。（证据键：old-default, old-explicit, g1-a007）
- 2) 核实际任务 Profile、模型、scope 与实例修订 — **PARTIAL**：实际计划候选记录 concrete owner ID、旧默认及新明确角色选择；完整 actual attempt Profile/model/scope/同一实例多标签尚未运行。（证据键：g1-a007, old-explicit）
- 3) 撤去必要候选能力再试启动 — **PARTIAL**：禁用真实默认 A 后不自动更换 C；显式 synthetic host proof 撤销拒启动且无 Run。其他必要能力因真实 native 不可核而未覆盖逐项。（证据键：g1-a007, old-revoke, old-failclosed）
- 4) 对同名或同模型其他实例重选并核原历史 — **PARTIAL**：同名 C 须显式理由，原计划中的 owner/selection 保持；renderer 同名实体 ID 绑定也绿（synthetic RPC）。真实角色权限及实际 M14 身份待验。（证据键：g1-a007, old-render-member）
缺项：多标签不赋权的完整场景、真实 attempt 的 Profile/model/scope、各必要能力撤销实效及用户 UI 待验证。

### M17-A008 全团队执行配置冻结/漂移边界 · PARTIAL · U:PASS/I:PASS/E:BLOCKED
原预期：无关/纯展示字段不漂移；P1 任一执行字段改变（未用成员也含）阻止旧准备接受，需重新预检；已有终结回执不覆盖；快照内容可追溯

- 1) 准备后只改头像/纯展示名或 P2 无关 Team — **PASS**：真实 P1 启动准备后仅改显示名/描述/头像，同时改无关团队 soul；原接受成功且冻结仍在原成员版本，synthetic readiness。（证据键：old-display）
- 2) 在独立新准备中改 P1 未用成员执行配置 — **PASS**：独立准备后改未用 reviewer 的 execution SOUL，真实 project rules 文件改字节分别拒旧接受。（证据键：old-drift, old-plan-drift）
- 3) 在各准备上调用原 accept — **PASS**：旧 prepare 的 accept 返回 configuration-drift/0 Run；仅有原终结拒绝收据可预检新键，终结不可改写。（证据键：old-drift, old-other-key, old-terminal）
- 4) 查看冻结全 Team 摘要及拒绝历史 — **PASS**：实际全 Team snapshot 比对所有成员，旧 revision 保留，renderer冻结成员投影已有 green；打包页面未验。（证据键：old-accept, old-display, old-snapshot, old-render-snapshot）
缺项：仅本地 U/I 合同通过；真实授权/预检与 App E 展示未验证。

### M17-A009 模板/实例手动升级仅未来工作 · PARTIAL · I:PARTIAL/E:BLOCKED
原预期：未升级实例及旧运行冻结事实不变；手动更新作用未来 Work，模板不自动覆盖项目 B 关系；历史模板/实例/Profile、模型、Skills、原会话仍可查，实际撤权另按实时处理

- 1) 保存模板 v2（时间至秒） — **PASS**：实际同秒模板 CAS且版本递增、历史保留；私有新 fixture v2 增模型更改。（证据键：old-template, g1-a009）
- 2) 查看旧工作快照及实例落后 — **PASS**：旧受理 Work frozen snapshot 原件完全不变，未升级 member updateGap=1，项目 local SOP/审核关系不变。（证据键：g1-a009, old-snapshot）
- 3) 手动更新实例并发起新 Work — **PASS**：显式只选 model 升级成员，局部 SOP 和 reviewer 不覆盖。新接受 Work snapshot 成员 rev/model 改变；旧 snapshot 仍相同。（证据键：g1-a009, old-upgrade）
- 4) 查两 Work 的 actual attempt 与审核关系 — **PARTIAL**：两实际 WorkRun、成员rev ID、reviewer 关系已核；真正两原生 attempts/Profile/Skills/会话没有启动，不宣称 actual attempt 验收。（证据键：g1-a009, old-render-snapshot）
缺项：两 Work 的真实 actual attempts/native 选择、历史原会话与真实 App 展示缺。

### M17-A010 多 Work 工作焦点及草案历史 · PARTIAL · I:PARTIAL/E:BLOCKED
原预期：只切投影不停止他人；W1 独立暂停，W3 取消无正式 Run；各 Work/Task/Run/plan/attempt/消息证据归属独立，不串联、重复派发或丢原状态

- 1) 受理 W1/W2 且实际运行 — **PARTIAL**：真实 W1/W2 独立 WorkRun、计划及 W2 运行态 control；执行 fixture 明确 synthetic continuation/ACL，非真实并行原生运行。（证据键：g1-a006-010, old-queue）
- 2) 群切焦点、开历史任务、切项目再返回 — **PARTIAL**：共享项目的 Work/计划来源独立；旧 sidebar project toggle 保留选择（renderer synthetic boundary），真实跨项目焦点/历史切换未操作。（证据键：g1-a006-010, old-side）
- 3) 暂停 W1、取消 W3 — **PASS**：真实 W1 pause、W3草案取消无 Run，另 W2 状态和 version 仍 running。（证据键：g1-a006-010, old-control）
- 4) 查询 W2 原生进度、W1/W3 历史及每条消息归属 — **PARTIAL**：真实 SQLite 有三个独立 Work，W2 仅节点 two，W1/W3历史保留；原生进度、消息归属、执行焦点没有真实会话。（证据键：g1-a006-010）
缺项：双真实 native Work、另一项目活跃/真实 App 焦点、原生消息/attempt归属未验。

### M17-A011 真实预检硬边界 · PARTIAL · U:PARTIAL/I:PARTIAL/E:BLOCKED/S:BLOCKED
原预期：各硬缺项拒绝、无 Agent 发出、没有半 Run；已核正常对照唯一通过；不得以提示只读、模型自述、隐藏降级或预算估算冒充硬条件

- 1) 完成原确认稿 — **PASS**：真实 Work 确认原需求稿，未确认、错确认摘要均不能 accept。（证据键：old-confirm, old-no-confirm）
- 2) 对每种独立故障执行实际 prepare，查看预期/实际策略与原因 — **PARTIAL**：实际物理目录移除及禁用必要 reviewer 分独立 DB 拒绝 configuration-unavailable；实际完整官方 Skill digest改字节拒目标/计划；独立预算/权限丢证 fixture 拒；当前 main native 预检所有非plan key blanket blocked，不能证明实际 Profile/model/强制只读/硬预算系统查询逐项。（证据键：g2-a011, old-skill, old-failclosed, old-budget, old-budget-drift, old-revoke）
- 3) 用原凭据试 accept — **PARTIAL**：上述缺目录/停 reviewer 原凭据 accept 原拒绝不复活，capability_runs/WorkRun=0；默认 production adapter 无真实证不能接受。其他真实 fault 不具备原生对照。（证据键：g2-a011, old-failclosed）
- 4) 对满足的合法对照请求重新预检与受理 — **PARTIAL**：显式 synthetic proof 下实际 SQLite 正常对照可接受且唯一，真实 production bridge 正向明确不可核，不能替代 E/S。（证据键：old-accept, old-authority）
缺项：真实失效 Profile/model、实际必要 Skill/B 其它分项、系统硬只读与预算强制证明、每种故障的真实 accept 和可用正向对照均缺。

### M17-A014 撤回、接受先后及竞争 · PARTIAL · U:PASS/I:PASS/E:BLOCKED
原预期：A 原 receipt rejected/withdrawn 且无 Run，禁止复活；B 返回原 accepted，不当作取消 Run；C 只有一份终结状态/原收据，原理由不重写

- 1) A 尚未接受时从有权入口撤回后试 accept — **PASS**：真实独立 A 两连接：withdraw 先提交后 accept 原回执 rejected/withdrawn，0 Run。（证据键：old-dual, g2-a014-016）
- 2) B 先真 accept 再撤回 — **PASS**：真实 B accept 先提交，后 withdraw 返回同 accepted，不取消唯一 WorkRun。（证据键：old-dual）
- 3) C 同时 withdraw/accept 并读原收据 — **PASS**：真实SQLite两个连接在 accept 事务中受控重叠（第二 busy_timeout=0）；竞争锁失败，原 accept成功，第二读取和重试只返回原 accepted。另模拟 withdraw响应丢失，原 rejected 不能被改写。（证据键：g2-a014-016）
- 4) 重开应用查看历史 — **PASS**：新 SQLite 连接查原两个终结收据/Run保持；真实 App 重开未执行。（证据键：g2-a014-016, old-accept）
缺项：U/本地 I 通过；真实有权界面撤回与打包 App 复开（E）未执行。

### M17-A015 超期、时限与原准备查询 · PARTIAL · U:PASS/I:PASS/E:BLOCKED
原预期：到期原子终结 rejected/expired、无 Run；所有入口同判定且原 expired 不复活/变 withdrawn；不可核时限不接受；历史列表保留精确原因/原键

- 1) prepare 后在期限前查询 — **PASS**：可控时钟+真实 SQLite 期限-1单位查询仍 prepared。（证据键：old-clock-entries）
- 2) 分别在截止后调用同键重放、get、list、withdraw、accept，而非依赖清理器 — **PASS**：5个独立连接/请求的同键、get、list、withdraw、accept 到期均原子 expired；0 Run且原 reason不变。（证据键：old-clock-entries）
- 3) 模拟回拨/重启原过期项与时钟不可核时接受 — **PASS**：持久时钟/boot回拨不可信拒绝 clock-unverified；后续 expiry与旧终结精确保留；禁止新键也会先留原 expired，只有确认原收据才重预检。（证据键：old-clock-restart, old-clock-invalid, old-expired-retry）
- 4) 从 UI 原来源查历史 — **PASS**：本地原来源 list/receipt 精确原因；既有真实 renderer synthetic RPC 按原键恢复，但未 E 展示实际过期历史。（证据键：old-clock-entries, old-render-history）
缺项：U/本地 I 通过；真实打包 App 历史界面未执行。

### M17-A016 重预检只在确认原拒绝无 Run 后 · PARTIAL · U:PASS/I:PASS/E:BLOCKED
原预期：仅明确 rejected 且没有 Run 的原收据允许同意图新 ID；旧准备终结不可复用，unknown 不能重发、撤回无回响应须原核；accepted 仅原 Run

- 1) 让原请求终结拒绝并取原回执 — **PASS**：真实配置漂移原终结 rejected/configuration-drift，0 WorkRun。（证据键：old-drift）
- 2) 修复配置后用新 clientRequestId 预检，比较旧键 — **PASS**：更新配置后必须带原 rejected receipt ID 才允许新 key 预检；新 prepareId 不覆盖旧。（证据键：old-drift, old-failclosed, old-expired-retry）
- 3) 对原未知/未终结请求试换新键重发同意图，再核原键 — **PASS**：prepared/unknown 新 key 同意图拒绝；人为控制响应丢失后原键查询 withdrawn 并核无 Run，仍禁止未确认新 ID。（证据键：old-other-key, g2-a014-016）
- 4) 对 accepted 恢复原工作 — **PASS**：accepted 仅原 receipt/Run；新连接恢复仍唯一accepted，禁止换新键，即便给另一次拒绝凭据。（证据键：old-accept, g2-a014-016, old-render-history）
缺项：真实 E 原键界面恢复/实际 native 仍未执行。真实本地 transport 丢失是受控 fixture，不是生产故障。

### M17-A017 未接受历史重开与权限撤回 · PARTIAL · I:PARTIAL/E:BLOCKED/S:BLOCKED
原预期：不依赖 UI 缓存，原待确认/拒绝/接受按真实状态可定位，只关联已接受唯一 WorkRun；撤权实时生效，外来源不可见/续派，拒绝历史不删

- 1) 建立 prepared、已拒绝和 accepted 三种历史 — **PASS**：三个真实独立 Work 在实际 SQLite：prepared、withdrawn拒绝、accepted 并只有一个 WorkRun。（证据键：g2-a017）
- 2) 正常重开且不保留前端 requestId — **PASS**：开第二真正文件 DB 实例，无前端 requestId 查列表均精确原状态和 receipt。不是 App/OS 正常重开。（证据键：g2-a017）
- 3) 从原来源查列表/详情并试有权继续 — **PARTIAL**：经实际 registerRPCRouter/domain controller 和 synthetic sender 读取 prepared，重复 rejected/accepted 回执精确；外 Work 看别键拒绝。真正有权 prepared 继续与真实界面没有联合验证。（证据键：g2-a017, old-accept）
- 4) 撤权后用旧凭据访问/接受 — **PARTIAL**：信任布尔撤回 synthetic sender 的历史、详情和 accept全部拒，原账 unchanged；真实 Electron sender身份/系统 ACL 撤权未执行。（证据键：g2-a017, old-untrusted）
缺项：本地数据库和 IPC 边界证明为部分；真实 E 正常重开清 UI 缓存和 S 外来源／实时授权撤回缺。

### M17-A018 自主计划多样本与完整需要 · BLOCKED · I:BLOCKED/E:BLOCKED
原预期：计划由负责人实际产生且满足冻结合同、必要授权/完成边界、无环真实分工；没有假定固定最少票数、实验 K/F 或强制接口先行；实际串并行/规模分布如实记录，不以数量代替质量

- 1) 全新 Work/原生负责人会话生成计划 — **BLOCKED**：生产真实原生负责人 readiness 不可核，未运行任何新原生会话。预编 fixture 候选不算真实自主样本。
- 2) 记录每样本真实首次、拒绝原因、最终自我修正 — **BLOCKED**：真实首次/拒绝/自我修正样本0；不能以脚本或固定计划代替。
- 3) 核计划目标/完整必要验收、实际角色/成员/依赖与阶段 — **BLOCKED**：仅同版真实计划 validator/单任务/group/失败诊断有证，但不是三个独立原生负责人样本。（证据键：old-single, old-group-plan）
- 4) 再与完整研发及非研发配置实测对照（见 M17-A077/A078） — **BLOCKED**：完整研发/非研发自然原生对照未执行。
缺项：F1/F2 ≥3原生独立负责人样本实测缺；无真实模型/真实 Native，不能计语言规划/效果。

### M17-A019 一层有界组、确认和防重复展开 · PARTIAL · U:PASS/I:PASS/E:BLOCKED
原预期：合法组/单票均可用，未经封存不执行，确认/重复/重启不产生额外 Ticket/派发；非法递归和跨组绕关卡拒；组全部必要当前成果齐备才汇合

- 1) 提交候选含前置/规格及必要产物的组 — **PASS**：真实 plan service 提交一层合法组含规格/前置/当前输出，及单票方案。真实组展平依赖与 exact 输出通过。（证据键：old-group-plan, old-single, g3-a019-reopen）
- 2) 未封存时试派发 — **PASS**：封存前调用真正 attempts.reserve：无正式 WorkRun 拒绝，node/Run/attempt=0、原 leader Task仍1；无原生派发。（证据键：g3-a019-reopen）
- 3) 完成宿主校验、封存并重复同回执 — **PASS**：实际 SQLite 受理封存，重复 accept 完整不可变 receipt、同 Run identity/live projection，第二实际 DB connection 原回执重放节点与依赖不增（3节点，0额外尝试）；受理 readiness synthetic。（证据键：g3-a019-reopen, g3-a019-merge）
- 4) 尝试递归/跨组自行新增并观察汇合 — **PASS**：非法递归 group/跨 group引用拒，0展开。实际两子节点原 artifact/ref/验证+terminal 的受控门，先完整一个及另一个未 terminal均拒 merge；两者 current exact artifacts 才生成唯一合并 attempt，replay 不新增。native evidence/authority 为 synthetic。（证据键：old-group-negative, g3-a019-merge）
缺项：结构/U和本地 I 通过；真实原生组执行/汇合、App E 不计。夹具初红只由排序/活投影误判，另存原件。

### M17-A094 第四独立 Driver 接入公共上下文能力（非厂商特判） · PASS · U:PASS/I:PASS
原预期：第四替身按同一注册和生命周期接口复用静态保续、动态 MD、安全门和单一回执；不改 Bot 业务、角色/工作流、不依赖厂商事件必到；结构结果不能冒充任意未来实际驱动兼容

- 1) 在现有 Registry 增新 adapter 及声明，公共业务没有新品牌/模型分支 — **PASS**：在原 DRIVERS registry Map 增第四独立 ID/adapter，明确权限支持 ask 和独立 capabilities 验路径、版本、实际 inert marker digest；未声明/不支持 full/能力缺均拒且0 create；生产公共业务无新 vendor branch，闭合 DriverId union 仅私有测试 cast。（证据键：a094-public-corrected, a094-four-combos）
- 2) 同一受管输入测试静态装配、原生自行压缩事实/两种事件可见性替身、当前 MD 再读/合同换版、恢复配置及回执 — **PASS**：四组合 native-persistent/controlled-reload × verified/no notice：真实 AgentRunService transport/SQLite 两代恢复同 binding/nativeId固定 role、model与配置；真实本地 MD h1/h2原读及40K完整输入两页比对，synthetic event bridge/原生压缩事实（显式说明）。（证据键：a094-four-combos）
- 3) 测当前动作 Gate、失证/原键、无通知合法继续、禁止旧版；观察公共宿主不主动发 compact/改阈值、动态系统 append 不出现 — **PASS**：旧版本、旧run/nativeTurn、未完整读、实时许可撤回均在真实 controller拒效果；无可靠通知不施额外 vendor 假设，current read后继续合法。5种缺证阻止启动，受控 unknown delivery同 original key查询不再派、issueCount=1；业务原安全fixture同Key一条，宿主compact call=0，动态MD不注入静态system payload。（证据键：a094-four-combos, a094-unknown）
- 4) 普通任务行为对照 — **PASS**：同独立注册 adapter真实普通 AgentRunService 路径可开简单 Task、发普通 turn且无 managed context/gate要求；与受管路径隔离。（证据键：a094-four-combos）
缺项：正式 F11 本来是仅测试第四替身，结构 U/I 为 PASS；不宣称已支持任意真实第四厂商、真实 native 压缩和 E/S。

## 原始回执及恢复证据

- baseA: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-fixes-results/A` ; output SHA256 `86a2d37add9044d8c0b97e0bda9df28fad78f5012a2f098ca71c69d7f09c821e` ; vitest SHA256 `bb3a30264901acd24bd70d7a5a5fc5959de97177e7043b15b95795aa32165b98`.
- baseB: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-fixes-results/B` ; output SHA256 `a5d540254d67247c350ba0e0be3408d6ab2f17fb1c3802c450aade839d062503` ; vitest SHA256 `f75409873373ac1630a2cf6bb12f9c6d0e1b238fc343638da6346245ad08330f`.
- G1G2: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/G1G2-supplement` ; output SHA256 `f8c5e73224df606b97a6c1459d739593091b8135d2a8955b37678d461435ca14` ; vitest SHA256 `f2944c0eac701e2134941105064389b316b1459bb6c1c60bc802d5513dacbb38`.
- A019replay: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/A019-replay` ; output SHA256 `6c61d137b49f3576329770b39cf69e855394e77035c5bbe930b22b744ad8d2c0` ; vitest SHA256 `97189754826f3ea99b77a151d50f64cdd8f7c3610b0f8eeb3602bdd0e1a6713a`.
- A019reopen: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/A019-unsealed-reopen` ; output SHA256 `1a66702167fe2cc0d98d1bb04b67803fe7c00cf2b5deedfc4384c111d3657564` ; vitest SHA256 `0d6873e452ff0f9b74d59590e5fb3f0107404b29e832e6cab597c1bc8e907a0c`.
- A094replay: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/A094-replay` ; output SHA256 `087744f12f05951b0da697a6cab852ab01424d1efded1b56ad829925fdd09274` ; vitest SHA256 `c87f591841e9d19924f3d863d290afe4b57359506f2615aa60ea62aa8763e3d2`.
- A094unknown: `/private/tmp/willyou-bot-development.g3HVpS/DEV07-A-fixes-formal/A094-unknown` ; output SHA256 `23a89e0bec30559e196ddae4f5f13abba96f2319395a6af28cb468ca204b9a5d` ; vitest SHA256 `571f47dec000474b11c28198a3d446bf7feb80e74207c0297802fd05638423e2`.
- A019初红 exact夹具：`G1G2-supplement/plan-service.test.ts.original`；根因说明 `G1G2-supplement/fixture-diagnosis.txt`。A019原始绿复验夹具 `A019-replay/plan-service.test.ts`。A094原失败仍在原DEV07-A-formal JSON及 groupB原日志。
- 私有测试 diff、全部源SHA与完整树对比：`private-test-only.patch` 和 `source-post-check.json`。所有证据路径/hash、每步骤对应精确实际测试 fullName、回执实际 ID 在 JSON。
- 资源：所有 runner 已 wait 且无超时，私有测试 tmp均清空，DB 和 scripted native finally 岗位释放；无真实 App/OS listener/账号/网络，无他人进程终止。系统 ps 在当前 sandbox 拒绝，未声称独立系统进程表证明。只保留证据及各自 home/cache。
