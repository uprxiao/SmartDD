# M17 第十轮前置实验与结果（2026-12-03）

**依据：** R0.3 / T0.12 / A0.11，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`、分支 `feature/0.1.8`。继续 R9 完整候选包和全轮技术审计。三组独立隔离：现有真实宿主＋实际原生 Codex 空会话、指定公开上游只读版本核验、前九轮及 P0.4 的证据/需求回溯。未改生产/原型、未发任何真实模型回合、无用户日常账号与外部写入。见 [冻结输入](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T12-20261202T163104Z-XK1iVA/轮次记录.json)、[总证据](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/manifest.json)。

## 1. 历次技术与 P0.4 实际证据完整性 / 当前需求追踪

基于**实际当前工作区与 Git index**，对第1—9轮每项总 manifest 的原件、SHA、可用 size 及对应 Git blob 逐条比对，复核冻结输入、群组登记/证据路径及记录的 group manifest digest。不是看各轮结论数量，更不把哈希一致推导为业务成功。

- **前九轮 1874 个清单文件**全部实际字节/暂存 blob 匹配，所有九轮 manifest 均核对；没有额外未清单文件。三份最早 group record 尚没有独立组 SHA 字段，保留历史覆盖边界（最早总轮次 manifest 已核），不补造原时的签名。
- 首次严格“历史文档字节应与冻版相同”检查产生六处 red：第一轮 T0.3 迁入历史时只修正相对链接（实际解析目标不变）；前五轮需求存档与现行 R0.3 只在一条修订导航行不同，规则正文逐行完全一致。保留初始失败、真实 frozenSHA、历史/现行 SHA 和修正后的严格限定比较；不把不同字节宣称同字节，不改历史清单或需求规则。
- P0.4 是**单独原型**，复核两次历史模型测试（含红测）和最终 UI/原型回归三份 manifest 共30 个文件，记录中的 manifest SHA 全匹配；实际存留 23 个 PNG 的精确 SHA、真实 PNG IHDR 尺寸及 Git index 全核对。当前共享原型清单 **12/12** 文件的实际字节和 index 仍与历史 P0.4 完全一样；这不是重新肉眼 UI 审核或正式 App。
- 仅复制上述12个已确认 prototype source 文件至本轮独立根，真实 `node --test tests/m17-model.test.mjs tests/m17-config.test.mjs` 同源两次 **19/19**、0 失败/skip；结束后源12/12再次 SHA 核对。未连接原 Vite、用户日常进程、真实 Agent、数据库或模型。
- 现行 R0.3 的19个明确 ID 全有 A0.11 映射，28个唯一 A、11个 E 均核齐；R16 只对应 A13 明确后置。阶段当前权威 Markdown 的实际本地文件链接无缺失（不核外部 URL 或页面视觉）。这只是结构性覆盖，不能推出操作/真实层级已执行。
- 最终 audit 004/005 同源 JSON 逐字节一致；初始 strict 比较红、002/003 修正、最终 P0.4 增加检查均保留。实际 [总核对](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/audit/attempt-005/result.json)、[原型复验](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/audit/prototype-replay-002/test.stdout.txt)、[脚本](实验/e00-all-evidence-integrity-audit.py)。

### 1.1 逐需求最高证据与仍未达成事项

另构建 [逐 R 评审核对账](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/audit/ledger-attempt-002/result.json) / [脚本](实验/e00-requirement-completion-ledger.py)。以当前真实 R0.3/A0.11、前九轮已核的关键实际结果文件及 SHA/可见 checks 为依据。两次输出 SHA 一致。下表是评审判断，不是通过证据机器自证：每种实际证据与其真正覆盖范围对应，较弱的候选、P/U、native direct API 或离线模型不可顶替实际业务验收。

| R | 已有最高层级依据（完整路径、哈希、A 对应见核对账） | 仍不成立的条件 |
|---|---|---|
| R01 | P0.4 真实浏览器原型、当前12文件未漂移 | 实际官方模板/入口及正式 App，用户原型评审 |
| R02 | P0.4、实际 SQLite 配置域/候选图及与 actual host 联合 | 生产图/IPC/宿主独占推进与全部旧行为 |
| R03 | 角色/团队/成员优先级、真实候选存储、冻结与实际 task | 实际产品本机配置与选人、真实账号能力与冻结 |
| R04 | 现有真实宿主协议夹具、既有实际 native receipt 和拒绝策略 | 真人确认、模型/宿主工具请求、全权限与 D04 |
| R05 | 实际 host task/turn/run/queue 与联合私有候选 | 生产业务 Run/Attempt/全部资源生命周期、真实 actor |
| R06 | 实际 Codex direct command、真实 Git 和 terminal 反例 | 真实模型工具约束、全写入/通用 Session 强证明、D04 |
| R07 | 两真模型 test session、真实 schema，strict authority 不具 | 真实同规格评审、严格 canonical 物理身份，有硬要求不自动降级 |
| R08 | 真 Git/test red/green、持久 receipt/适用版本候选 | 实际独立评审及正式 Gate；预算/重试/返工上限 |
| R09 | 真实库/服务重开、候选 unknown/取消、原生 gate/排空部分 | 真实生产 App、所有 actor/资源恢复；一般 terminal unknown |
| R10 | P0.4 与实际候选关联任务/版本/队列 | 实际 App 界面、IPC、可追溯历史 |
| R11 | 现有实际 host acceptance/业务请求和原回归 | 统一生产启动与授权/实际效果证据；Bot 后置 |
| R12 | 真 Skill 消费样例、实际完整 tree/role catalog、命名依赖和显式调用反证 | 官方最终选择、适配及权利/实际调用和全部权限；非排他 |
| R13 | 真实测试/命令/版本和候选 Evidence | 实际项目/打包 App 的完整用例与真实启动/业务/异常/持久化/清场 |
| R14 | P0.4 合成展示和候选交付/复盘边界 | 实际交付汇总、真实本次复盘与独立修订确认、不自动改规则 |
| R15 | 实际本地 Git/测试、离线准备闭环、两真模型 Skill 回执 | 真实单/多/依赖 Ticket 研发与独立评审/交付，追加调用授权 D05 |
| R16 | R0.3 明确后置 | 不执行，不计首期缺陷 |
| R17 | P0.4、实际旧库/候选配置、原回归 | 生产编辑器、修订/复制/运行与完整迁移 |
| R18 | 实际 host＋冻结 DAG/确认/领取及真依赖 Git 候选 | 正式结构化计划、真人决策、真实 Worker 及受限恢复 |
| R19 | 真 Git 分支/工作树/依赖、双向 common FIFO 及 real metadata | 正式生产集成协议、全入口/真正 actor/授权与完成 |

18 个首期 R 尚非正式完成，R16 明确后置。全部正式 A **0**；任何先前 test-only authority、候选证据、历史 P 结果都不冒充正式通过。为后续真正验收，A0.12 候选进一步明确 A09 交付/复盘与独立修订、A12 对 R13/R14 的直接映射及每条用例最低证据合同；不改变 R0.3、不用增加 A 数冒充验证。

## 2. 上游固定版本公开来源核验


按 R9 已有本地准确公共地址及 pin，隔离 HOME/XDG、禁用凭据与提示，只读 HTTPS，不执行上游代码。PStack 声明 commit `25abb38559ddbabec563646224d09eff9a250eca`、Matt pin `fe3b143d813e0d9f0b22531e4e4c5f239745d643` 各一次实际精确 fetch 均有界超时（90.005/90.004秒，exit 124、原 stdout/stderr 空；真实 bare 库 FETCH_HEAD 0 bytes、无 refs/objects、目标无法解析）。**两源独立公开证明均阻塞**，不能推断网络原因、仓库可见性或许可；未认证重试、换源、猜测或将记录脚本 exit 0 当业务成功。

不依赖外网补核 R9 17 个包48文件与两 LICENSE：实际50条文件路径/bytes/SHA256/canonical blob SHA1 全匹配。Matt 43 条实核本地 pinned Git commit/tree/blob；PStack 7 条为安装镜像匹配、无本地 Git 对象链，版本仅安装 metadata 声明。两次本地 verifier 输出逐字节一致，合成 object 自检和真实离线重放通过。**不提升为独立上游来源或再分发权证明**，最终实际选定官方 Skill、适配/支持依赖及许可仍有前置。见 [公开读取原收据与结论](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/provenance/README.md)、[原始失败](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/provenance/attempt-001/fetch-summary.json)、[本地复核](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/provenance/verify-002/result.json)。

## 3. 实际现有宿主与真实原生空会话

使用实际现有 AgentRunService/AgentStore/CodexAppServerInstance/JsonlRpcPeer/MacProcessIdentityReader、真实 disk SQLite/migrations 及本机 Codex CLI 0.171.0，依据 R9 私有合并源，真实上述宿主源文件与 HEAD 相等。仅隔离启动 seam、被动观测、明确关闭可选 model catalogue callback；private HOME/CODEX_HOME/cwd、OS network-deny。未发 account/auth/model/list/turn/command RPC，0 turns；实际 native startup 曾自动尝试 WebSocket preconnect，被网络 sandbox 拒绝，无成功外部连接或模型响应，不将其说成没有任何联网尝试。

| 观察 | 实际结果 | 结论边界 |
|---|---|---|
| D01 | 原 task/profile/cwd/stateRoot/compatibility 同，规划或改 worker role 的 host 都选同一 binding/hash，generation 1→2→3；真实 default goal/get 报 thread not found | 旧 continuation key 未含角色；不能从已记录 native_id 推定实际恢复成功 |
| D02 | 将冻结完整 role binding digest 放入实际 host compatibility，规划/worker 各自真 fresh thread 不同；同 digest 新 task 另有真实 thread；同 digest 空会话恢复仍失败 | 可用作冻结身份候选输入，不是续轮、实际权限或独立模型证明 |
| D03 | 实际 selected skillRoots 名称/路径符合，其他项目原生 Skill 仍可见；同时传原 nativeProjectSkillRoots 守卫真实拒绝，未发 thread/start/resume | 指定集合加载非排他隔离；不可原样复用 standalone 排他守卫 |
| D04 | 修改规划包支持文件，原名称/路径守卫仍真启动；候选 beforeThreadOpen 全树 SHA 在 thread/start 前拒绝；原文恢复 SHA 一致 | 需要冻结全树与角色授权；本策略为候选，非运行时每次调用或正式接入 |
| D05 | 单独 TEST-ONLY 禁 optional goal probe 后，实际同角色与变角色 resume 调用都报 -32600 no rollout found for thread id，真实空线程无 rollout | 原 default 及 raw resume 双重反证；**仅零 turn 空会话**，不证明带真实历史的恢复不支持，不建议关闭正式目标守卫 |

保留初次1/4（includeTurns:true 观察 API 未支持）和第二次2/4（真正 native 恢复目标失败）的红测及诊断。最终同源两次各5/5为通过真实观察（含拒绝/失败的断言），每轮真实13个 native process、6个 fresh 空 thread、7个失败/拒绝。四次40个本轮 root 有实际出生/退出回执，均独立批量核 stopped；正常 close 和实际 native group 排空，另有明确受控 unknown 注入拒绝释放，非一般 terminal 全 Session 证明。真实成功 native restore 数0、模型回合0、正式验收0。见 [实际宿主组依据](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/driver/README.md)、[结果](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/driver/result.json)、[同源复跑](../验收/证据/并行测试/M17-T12-20261202T163104Z-XK1iVA/driver/repeatability.json)。

## 4. 本轮评审结果及尚未完成的验证

T0.13/A0.12 为前置评审候选，R0.3、P0.4、生产源不变。当前已建立19条需求可追溯审计和28条用例正式证据合同；已做的实验不当成正式用户功能。剩余实证不能靠重复空会话或合成模型替代：

1. D04：保留既有 M14 独立并发与条件式 workflow 独占或另行批准 strict 全局串行；通用 terminal 未能证明完整排空时的资源政策、实际权限/审批、预算未知、退出/清理、同项目多 Run、官方严格评审规则等尚未确认。
2. D05：既有获准每执行器一次模型回合已用尽，AGY 终态不明不能自动重发；真正实际保留历史的同/异 role continuation、E07 实际单/多依赖 Ticket 研发、同版本独立评审和实际模型身份/权限/费用凭据需新明确受限授权与实际账号支持。R4 两个真实 Skill/usage 不证明严格 canonical 物理身份；未知不得冒称。
3. E05 两公开上游独立验证均阻塞，须外部可核来源、最终包裁剪/职责适配、许可证审查和真正执行实证。仅对本地内容及原生加载有依据。
4. P0.4 用户评审、正式领域/IPC/DDL 及全生产接入、独占维护门/旧 writer 迁移、全原入口与打包 App 真实 E/S 均未开始；须在已确认范围正式开发授权后完成。后置 E06/A13/R16 不计首期缺陷。

本轮不是完成 M17 或正式验收，继续保留全部实际红/阻塞/未知。
