# M17 开发前技术专项第五轮（2026-12-02）

**范围：** 用户持续目标“所有的验证都验证完”。依据 [R0.3](../需求.md)、[T0.7 历史](历史/技术方案_T0.7_20261202.md)、[A0.6 历史](../验收/历史/测试用例_A0.6_20261202.md)、[第四轮](前置实验与结果_第四轮_20261202.md)。本轮推进隔离真实 Electron 启动门、冻结 Skill/来源与候选原生角色包、真实旧库配置域候选，以及针对前三轮调度风险的私有源码实验修订。额外模型预算和 D04 产品策略仍待确认；不触发额外模型调用；不改生产源码或合成原型，不等同正式 M17 验收。

## 1. 工程基线和证据

- feature/0.1.8 / HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7；macOS arm64，Electron 42.11.14（真实无窗隔离子 App；其他实验 Electron-as-Node）、现有 native identity helper、既有本地执行器；实际源、数据、HOME/缓存和工作目录均为专属夹具，不触及日常 App、凭据或用户项目。
- 三 Agent：协调者真实 Electron/真实原生 Skills/本地候选来源与角色包；执行者一实际旧迁移器和配置域；执行者二 private source candidate patch / 原有回归与资源冲突策略。
- [冻结输入](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T07-20261202T153201Z-vJAG3H/轮次记录.json)、[完整证据清单](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/manifest.json)。候选源码改动只在私有快照，生产 src 与 HEAD 一致。已归档首次红测、同判据复验与失败性质，不累计复跑为额外业务通过。

## 2. E01/E03/E09/A23/A28：真实 Electron 启动层

使用本机实际 Electron binary，独立 minimal app（BrowserWindow 数为 0，无 GUI 操作），各子进程设置准确独占 userData。真实 `app.requestSingleInstanceLock`，仅成功持有者进入 fixture 维护标记，实际 child PID/出生和退出由现有 native helper 核验。

| 判据 | 实际结果 |
| --- | --- |
| I01/I02 | 首个 app 取得同 userData 锁并 ready；第二实际子进程被拒绝，退出 75，首个收到 token/userData 匹配的 second-instance，维护记录只有原持有者。 |
| I03 | 两个不同的 userData 实际 app 同时存活，各只有自己的维护记录，不互相阻塞。 |
| I04/I05 | 正常退出真实 before-quit/will-quit/quit，native 身份 stopped；后续同 userData 的新进程取得锁，按顺序进入，未提前进入。 |
| I06 | 仅对经出生身份核验的本轮自有 C 进程故障注入 SIGKILL；准确进程停止后，新 C2 可取得同 userData 锁。不能由此推导独立 Worker 已排空。 |
| I07/I08 | 两个新实际进程争同一新 userData，仅一个取得；错误 fixture 路径守卫拒绝、无额外维护写入。 |
| I09 | 另一个隔离测试 app 明确**未调用单实例协议**（模拟旧版条件），仍存活时，使用新协议的同 userData app 实际可取得锁；两个维护标记均存在。由此单实例锁只约束遵循协议的进程，不能代替旧进程退出/维护独占验证。 |

[最终 9/9](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/attempt-003/result.json)、[实际清场](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/attempt-003/cleanup.json)、[复跑](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/repeatability.json)，脚本 [minimal fixture](实验/e03-native-instance-fixture.cjs)、[实际进程探针](实验/e03-native-instance-probe.py)。首轮 8 项，增加旧版不参与边界后同源独立两次均 9/9；无窗、本轮自有进程组全部 stopped、私有数据清理。此为真实启动原语，不是实际 WillYou 产品启动/迁移或 UI 验收。应在实际宿主启动前统一 acquire，同 data 旧版不遵从条件与独立 actor/未知 receipt 必须另行验证。

## 3. E05/E10/A11/A27：原生 Skill 冲突、真实冻结完整性与候选库

### 3.1 真实执行器目录的碰撞/缓存反证

实际本机 Codex 0.171.0、Claude 2.1.334，在 OS deny network 和私有状态/合成项目下运行，无任何 auth/prompt/thread/start 调用，真实原生目录/manifest。候选宿主在启动前核 selected stable source ID、有效名、文件内容 SHA，冲突/变更/缺文件明确阻塞；候选 guard 不是正式 production preflight。

| 判据 | 实际结果 |
| --- | --- |
| F01 | Codex 原生 `skills/list` 同时返回两个同名、不同私有路径且 enabled 的 Skill；候选根据两个实际 source/content 拒同名冲突。 |
| F02 | 原项目 mandatory Skill 和私有节点同名版本原生同时可见；候选拒冲突，不认定项目强制规则会自动赢。 |
| F03 | 原始合成源变更后，实际 native catalogue 指向旧私有 frozen copy，冻结 SHA 保持，原源新旧不同；不把链接/路径等同内容冻住。 |
| F04/F05 | 故意改写再删掉本轮测试 frozen 文件，实际原生目录仍返回旧路径和 enabled；候选凭实际 SHA/存在性拒绝，不启动。**实际目录显示/缓存不是当前文件版本证据**。 |
| F06 | Claude 对两个相同 inline plugin ID 的真实 list 同时返回 enabled/不同安装路径；候选拒同有效名。 |
| F07 | 两个不同插件 namespace 下的同 base Skill，实际 validate 提供两个独立 namespaced IDs，session list 两个 inline plugin；可按实际有效名区分，mandatory 规则仍不得覆盖。 |

[最终 7/7](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/skill-attempt-002/result.json)、[脚本](实验/e05-native-skill-conflicts.py)；同源两次独立运行全部一致，真实 RPC 自有组已停，私有 fixture 清理。

### 3.2 已命名候选来源的本地只读核对

依据 [F39/F40 前期来源](../../../F39_F40_内置Skills与研究来源.md) 的本地根，逐项记录真实文件/嵌入式 source path、内容 SHA、实际本地 license/NOTICE 证据及来源版本；不归档第三方 Skill 原文、不安装、不调用模型/上游脚本。**并非最终官方内置清单或法律许可结论。**

- Matt Pocock 本地 Git 固定 HEAD fe3b143d813e0d9f0b22531e4e4c5f239745d643，Orca 本地 Git 固定 HEAD 1a23c997a27964bbf5d9e5db3db02d7454938343；各相应匹配 candidate 实际文件字节与 HEAD 内容哈希一致，根有实际 MIT license 文本。
- PStack 安装镜像实际 MIT 根文件、安装 metadata 声明镜像 commit 25abb38559ddbabec563646224d09eff9a250eca / upstream version 0.15.36，并核现有候选文件；上游 Git 未独立拉取核验，不能把安装记录当已证实上游历史。
- 71 个来源候选记录、70 找到实际源；发现 Matt / PStack 的 `tdd` 同 declared name；PStack 单独的 research 未发现，不据别名虚构。Orca 部分模板 Skill 为嵌入 TS source，非可直接 native 安装。13 个本地已装能力记录来源，不假定拥有再分发权。未拉取的 Damian/Spec Kit/Shipit 等只作为参考，不声称可内置。
- [实际来源检查 4/4](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/source-audit-attempt-002/result.json)、[核对脚本](实验/e05-skill-source-audit.py)；001 脚本字符串引号语法错误先于任何检查，保留失败原件。

### 3.3 一个九 Skill 研究候选包的实际原生兼容

从上述实际本地源选择研究样本（不等于用户已选官方模板）：Matt 的 grill-with-docs、research、codebase-design、to-spec、to-tickets、implement、code-review、retro；PStack 的 create-verification-skill。把这九个目录完整复制到**私有**候选包，比较全部实际文件 SHA 和可核 Markdown 相对链接；源文件始终不修改。未穷尽动态依赖、外部应用权限或所有第三方 Skill 使用场景。

- K01：九个候选包实际内容复制校验与已识别相对链接在冻结目录存在。
- 首次 K02 以 base-name 判断真实 Codex 目录出现红测：实际上 Codex 即使经 extraRoots、features.plugins=false，也为有祖先 .claude-plugin 的目录返回 `m17-role-research:<base>`，不是原 name。K02a 实测确认 namespace；K02b 再将完全相同内容按无 plugin 祖先的 Codex 私有布局加载，实际名称与冻结目录逐项精确吻合。**每个执行器投射需要记录真正 native effective ID；不能直接共用 Claude 插件布局和 Codex base-name 验证。**
- K03/K04：实际 Claude CLI 验证提供九个 namespaced Skills，session 私有插件路径一致；源文件 SHA 不变。没有执行这些 Skill 指令。
- 第二次 fixture 正在复制后因同名 HOME 建目录冲突（位置隔离错误）而失败；修正独立 HOME 目录后最终同源两次实际 5/5，通过并清场。

[最终 5/5](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/pack-attempt-004/result.json)、[代码](实验/e05-candidate-skill-pack.py)、[完整未改写原始观测](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-INSTANCE/pack-attempt-001/result.json)。正式选择、支持依赖、实际模型执行/权限、许可/NOTICE 清单仍需确认；不能因目录通过就自动批准发布。

## 4. E09/E10/A16/A18/A28：配置域完整候选真实持久化

实际旧 schema 43 SQL / genuine runner，候选追加持久配置域，合成 Profile/provider/Skill/项目及旧运行资料。以下为实际 SQLite 事务与候选产品契约，不是生产 Team/Workflow 服务/DDL。

| 判据 | 实际验证 |
| --- | --- |
| C01/C02 | 真实旧库结构及代表数据；后段 SQL/receipt 失败整事务回滚；成功扩展仅一次，旧表/旧行/旧迁移账本前缀保持，旧 SQLite sequence 按预期迁移变化。 |
| C03/C04 | 2 队/7 成员，成员多角色、每 team/role 唯一默认、跨队/错误成员拒；实际事务默认改选、过期 team revision CAS 失败，不覆盖现值。 |
| C05/C06 | 官方定义不可写/删/创建新官方版；复制到用户版保留源修订；模板拒 Profile/账号/私有路径字段；有效多起点 DAG 成功，12 类非法图/删除引用、隐式放宽边界拒，显式重接可保存。 |
| C07/C08 | 同一定义两团队、实际绑定 node > role > default，复核槽位查重；失败/缺默认/角色能力等无法满足时阻塞，不自动换人/降级。 |
| C09/C14 | role/member/node/mandatory project 四种真实本地 Skill 版本/稳定 ID/文件 SHA 合成，冲突/缺失/不兼容/mandatory 禁用/未发布文件变化阻塞；实际 Skill 或 Profile/Provider 在 preflight/start 之间变更，原签名拒绝且无新运行。 |
| C10/C15 | 实际一次事务写冻结运行、binding、receipt，故障注入回滚全部；同意图 key 幂等、不同摘要拒；同模型名多个不同成员在候选独立 session 策略仅允许计划选择，严格模型身份未知仍拒绝，实际 session 需运行证据。 |
| C11–C13 | 后续定义/角色/成员/Provider/Skill 版本可新建，原历史冻结不改；已有引用/冻结快照、binding、receipt 禁止修改移除，停用归档不运行；实际两连接 CAS、关闭/重开内容/完整性一致；旧版本迁移器拒新版。 |

[最终 15/15](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-CONFIG/attempt-005/result.json)、[实际 SQL/脚本与说明](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-CONFIG/README.md)、[复跑](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-CONFIG/repeatability.json)、[清场](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-CONFIG/group-cleanup.json)。001/002 首次 fixture 对旧 schema 的自动索引和 SQLite sequence 预期变化比较不当，保留原件；修正比较后扩展实测从 13/13 至 15/15，同源两次独立运行、归档 replay 再运行均一致，2 frozen Run/10 binding/2 receipt；合成 profile/skills 无真实用户配置。真实生产 DDL/服务、真实模型权限、外部文件并发发布、维护门实际接入、产品 UI/归档与删除策略仍未验证。

## 5. E01/E03/E08/A05/A15/A23/A26：真实私有源码修订与兼容性反证

用冻结生产 HEAD 的真实 AgentTaskService/AgentRunService/DelegationService/DirectoryQueue/ScheduleService/AgentStore、genuine bundled migrations 和磁盘 SQLite。在**私有源码快照**中实现两种候选协调策略，完全不改当前项目生产 src。确定性离线 DriverInstance 和 drain/process identity fixture，不是实际 native 模型/OS 进程排空。原有测试断言不改；明确区分候选预期红与真实产品已确认行为。

| 实测轮次 | 结果 |
| --- | --- |
| 001：未改 HEAD 运行候选严格合同 | 4 个选中候选判据红：普通工作绕过旧委派 slot、旧启动取消非委派 queued、无新 admission 证明及重开 active/unbound 误派发。前者可能是现有确认的普通规则，不一概称缺陷。 |
| 002：strict 私有候选 | 8/8 实测；全部同根写者统一独占 FIFO、不同根、别名；保留重开 queued/unknown active，精确未启动释放、已 native process event 后错误保留，按 owner 取消/排空才交接。 |
| 003：候选保留原默认模式 | 原 4 文件定向回归 86 通过/1 原有跳过；不等于 strict 兼容。 |
| 004：仅把原 M14 夹具参数切成 strict，断言未改 | 原 P1/G3/E12 所选 8/8 **真实红**，37 其他未选。既有实际 M14 允许无关普通同根任务重叠、正常 turn 结束保留绑定；G3 允许独立 turn 活跃时准备工作树。不能用新方案无声推翻用户已确认行为。 |
| 005：conditional 初稿 | 候选阻塞调度自激反复安排，造成微任务饥饿；确认私有 runner 路径和 PID 后仅结束自有 worker，保留失败日志，0 完成用例，不将附件失败称为生产缺陷。 |
| 006/007：修订 conditional / 最终 combined | 初次修正选定 4 绿；最终全部 13/13。真实候选 M17 claim / receipt / 队列与 accepted turn 同一事务；同根旧共享 owner 多个可观测；未领取 M17 时普通并行为原行为，M17 独占等待后新同根写不得越过，等全部旧 owner 排空；不同根仍可运行。 |
| 008：最终候选、原 M14 夹具仅 opt-in conditional | 原 4 文件定向回归 **86 通过 / 1 原有跳过**，P1/G3 原断言仍绿。M16 原独立测试夹具保留默认路径，实际 M17 claim 时 M16 接续由新增 C01/C03 专项验证；不冒充全部实际产品回归。 |

专项关键事实：

- F04/F06：仅 current admission token + 无 run、未有启动/dispatch 证据的确定失败/取消，允许单独记 unstarted release，不伪造原生 drain；F07 实际已有 process 事件后 open 失败仍以明确 run 保留，须独立证明排空。
- C01：两个旧同根独立实际 host run 并行，M17 claim 进入后新增普通及实际 M16 排队；一旧排空另一仍在，不释放整体门；全排空后 FIFO 交接 M17→普通→M16；候选同 key 原 receipt 幂等，不同内容拒绝。
- C02：旧 pre-run 已占 admission、resolveLaunch 尚未绑定时 M17 到达，成功/确定失败两分支均不抢占旧 owner。
- C03：实际已排 M14 子→M17→M16→原父任务通知，正常 retained history。
- F05/C04：实际关闭/reopen SQLite 后，unknown active/unbound/shared owner、候选原 claim/receipt/queued 保留，不自动取消或重派；不同根不误阻塞。

[完整原件和复跑](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/README.md)、[未改 HEAD 反证](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/attempt-001/result.json)、[strict 原测试不相容](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/attempt-004/result.json)、[最终候选 13/13](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/attempt-007/result.json)、[原断言 conditional 86/1](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/attempt-008/result.json)、[合并私有源码 patch](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/combined-final-candidate.patch)、[归档复跑脚本](../验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-COORDFIX/replay.sh)。全部 8 次原件及清场收录，私有来源/依赖/HOME/cache/DB 已清理。

**D04 候选选择（未代用户决定）：**

- 方案 S：全局严格同根独占串行。技术候选可做，但变更 M14 已确认的无关普通任务同根并行行为；必须单独接受产品变更并同步正式需求/用例，不能把 8 条红测改预期冒充兼容。
- 方案 C（建议）：条件式工作流独占。默认不改变现有普通同根并行，统一记录已有各 owner；当某个 M17 独占 claim 进入队列，冻结新同根普通/定时 writer，尊重先排 M14 项，精确等待所有已存在 owner 排空后进入工作流并按队列交接。实际纯候选/兼容性定向证据支持此方向，仍待用户确认。必须进一步验证全写入口、尾部公平性/饥饿、真实业务/手工终端、project preparation、同 task 后续 turn、prewarm（实验 disable）、生产 DDL/migration、跨进程 epoch/维护门接入和真正 native drain。不能直接把 candidate patch 合入生产。无确定未启动/实际终态与排空证明的历史 unknown 保留，后续恢复/用户决策另验。

## 6. 当前收口与未验证事项

本轮新增 25 个实际协调者观测（Electron 9、native Skill 7、来源核对 4、候选角色包 5）＋真实 SQLite 配置域候选 15、私有源码协调候选 13 个唯一技术判据/观测。额外保存 strict 与 M14 的 8 条真实不相容红态、conditional 定向原回归 86 通过/1 跳过；不重复计数、不增加整条 A0.7 正式业务通过。

| 仍需闭环的用户范围 | 当前阻塞或下步 |
| --- | --- |
| E01/E03/E08/E09 的实际正式宿主/维护与协调、旧 App/所有 writer 生命周期、生产 DDL 和配置 UI | 候选证据已较实在，仍需要 D04 资源策略选择、正式实现授权及真实 App/旧入口完整回归；不是再增加 SQLite 合成绿测能够替代。 |
| E05/E10 实际 AGY、严格模型身份及实际工具权限；最终官方包的实际消费 | 前四轮实际 Codex/Claude Skill 消费成功、AGY terminal unknown。本轮未自动重发或额外消费；真实模型请求额度及可证明身份/评审默认仍需确认。官方候选选择/依赖/许可/NOTICE 审查后实际验证。 |
| E07/E04/E11 在同一真实规格和集成 SHA 上的真实模型研发及独立评审、正式 Gate | 已有真实 Git/测试+确定性 Worker 候选完整闭环，不是实际真实模型研发；额外受限模型请求及 D05 实际项目/权限边界待确认；独立真实评审证据不得用此前无关的 Skill 冒烟代替。 |
| E06 | R0.3 明确禅道后置，不纳入首期执行。 |

仍不宣称前置技研已经全部完成，更不宣布正式验收通过。下一轮只在已授权范围内推进，实际 D04 产品改变及额外模型消费须分别明确。

## 7. 复跑入口

所有实验只针对私有临时根，不使用日常 App/配置。协调和配置组复跑按各自 README 及归档脚本（见上文）执行。

协调者组从本仓库根执行，使用真实已安装 Electron/native CLI：

```sh
D="docs/里程碑/M17_多Agent编排"
I="$D/验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/input"
P="$D/技研/实验"
W="$(mktemp -d /private/tmp/m17-r5-replay.XXXXXX)"
mkdir -p "$W/bin" "$W/instance" "$W/conflict" "$W/source" "$W/pack"
cp out/native/willyou-process-identity "$W/bin/"
python3 "$P/e03-native-instance-probe.py" --root "$W" --out "$W/instance" --input "$I" \
 --electron "$(node -e 'process.stdout.write(require("electron"))')" --fixture "$P/e03-native-instance-fixture.cjs" \
 --helper "$W/bin/willyou-process-identity" --node "$(command -v node)"
python3 "$P/e05-native-skill-conflicts.py" --root "$W" --out "$W/conflict" --input "$I" \
 --base-probe "$P/e05-executors-offline.py" --codex "$(command -v codex)" --claude "$(command -v claude)" \
 --node "$(command -v node)" --helper "$W/bin/willyou-process-identity"
# 源路径按 F39 本地已核冻结路径传入；只读，不安装、不复制入库
python3 "$P/e05-skill-source-audit.py" --out "$W/source" \
 --matt /Users/liubu/hx/3.GitHubProject/mattpocock-skills --pstack /Users/liubu/.codex/skills/pstack-backnotprop \
 --orca /Users/liubu/hx/3.GitHubProject/orca --codex-skills /Users/liubu/.codex/skills --agent-skills /Users/liubu/.agents/skills
python3 "$P/e05-candidate-skill-pack.py" --root "$W" --out "$W/pack" --source-audit "$W/source/result.json" \
 --base-probe "$P/e05-executors-offline.py" --codex "$(command -v codex)" --claude "$(command -v claude)" \
 --node "$(command -v node)" --helper "$W/bin/willyou-process-identity"
```

每次新建私有输出目录；原始结果与实际 native/源文件哈希为证据。此复跑无实际模型或外部网络。
