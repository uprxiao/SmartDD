# M17 开发前技术专项第三轮（2026-12-02）

**范围：** 用户要求继续补强验证。基于 [R0.3](../需求.md)、[冻结 T0.5](历史/技术方案_T0.5_20261202.md)、[冻结 A0.4](../验收/历史/测试用例_A0.4_20261202.md)、[第二轮](前置实验与结果_第二轮_20261202.md)；现行候选 [T0.6](技术方案.md)、[A0.5](../验收/测试用例.md)。真实模型/账号与消费额度另需明确确认，本轮没有账号登录、真人授权代办、外部模型调用或生产实现。

## 1. 执行基线与范围

- feature/0.1.8 / HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7；生产 src 未改，P0.4/R0.3 产品规则不变。macOS arm64，独立私有 HOME、数据、缓存、源码及临时项目。三个 Agent：协调者实测真实本机执行器的目录/插件/原生会话启动；独立组分别验证共享资源协调、旧库真实迁移原语。
- [冻结输入](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/input/SHA256.txt)、[执行器版本/二进制摘要](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/input/native-binary-identities.json)、[轮次记录](../验收/并行测试/轮次/M17-T05-20261202T141336Z-vLEsko/轮次记录.json)、[证据清单](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/manifest.json)。
- 新增 **31 个技术判据/观察：真实原生执行器 13（含确认阻塞边界）、实际既有协调服务/候选适配 7、真实生产迁移器和候选扩展 11**。重复执行、探索命令、观察到的风险均不增加正式产品通过数。真实模型、生产工作流、打包 App 正式验收仍未执行。

## 2. E05/E10 真实原生执行器（A11/A17/A27 部分证据）

实际本机 Codex CLI 0.171.0、Claude Code 2.1.334、Antigravity 1.5.14（可恢复指纹见第一节）。仅隔离 HOME/配置/合成项目，执行 macOS OS-level deny network 沙箱；Antigravity 后续仅允许 loopback 本地后端，仍禁止外部网络，无 API Key、登录、authenticate、turn/start/session/prompt。内置 Skill 和普通原生项目 Skill 仍可出现；以下为目录/初始化判据，不是模型读取内容、执行工具或排他权限的判据。

| 判据 | 实测结果及边界 |
| --- | --- |
| N01 | 三个已安装执行器在无网络私有环境实际返回版本；不能由版本推出模型可用。 |
| N02-a/b | 两个独立真实 Codex app-server 各登记三项冻结 Skill，目录逐项核对名称/路径/启用，另一节点不出现，共享原项目 native skill 仍可见；因此指定集合非排他。 |
| N03-a/b | 实际 `thread/start` 返回不同本地会话 ID、空 turns、`approvalPolicy=never` 和 `sandbox.type=readOnly/networkAccess=false`；打开后目录仍为该次冻结 Skill，`thread/read(includeTurns=false)` 返回同一 ID。另真实发现 `includeTurns=true` 返回 -32601 “list_turns is not supported yet”；历史读取必须按实测协议，不可假定接口存在。未调用模型，不宣称任何模型生成的写动作已被强制阻止。 |
| N04-a/b | Claude CLI native plugin validate 实际解析两个不同私有插件和各自三项 Skill，精确 provides，冻结文件摘要可追溯；这比纯文件目录存在更强，仍不是模型消费。 |
| N05-a/b | `--plugin-dir` 的真实 plugin list 将相应私有插件识别为 `scope=session`、inline 且路径匹配；plugin details 实际列出三项 Skill、另一节点不出现。自身内置插件仍可见；其 projected token cost 是估计，不是实际模型账单。 |
| N06 | 实际 Claude CLI 对无效 JSON 插件 manifest 返回 exit 1、success=false，不把不存在或无效插件当有效加载。 |
| N07 | 真实 Antigravity ACP v1 initialize 返回 Gemini API Key（以及其他 OAuth/企业）认证方式与能力；仅证明握手，不证明可用账号。 |
| N08 | 完全禁止网络时 `session/new` 实际失败于本地语言服务器 bind 127.0.0.1（-32603），不是认证失败，需区分环境前置。 |
| N09 | 仅放行 loopback 的新私有进程能够跨过上述本地 bind 前置；`session/new` 明确返回 -32000 Authentication required。因没有授权的凭据，真实会话创建、Skills 消费与模型回执未执行，不能跳过该边界。 |

[最终实际 13 项](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-EXECUTORS/attempt-004/result.json)、[原生协议/命令原件](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-EXECUTORS/attempt-004/)、[清场证据](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-EXECUTORS/attempt-004/cleanup.json)、[复跑对照](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-EXECUTORS/repeatability.json)，[探针](实验/e05-executors-offline.py)。

attempt-001 保存 CLI help/版本、Claude 探索 inventory、loopback 控制；这些不计正式判据。attempt-002 确认目录/启动，但 Antigravity 完全禁止网络时的本地 bind 错误不能作认证结论；attempt-003 在新的私有根增加真实启动只读回执、历史读取兼容性及 loopback 前置；attempt-004 加强精确回执和错误码判据并实际复跑，13 项同结果。两轮原生 RPC 子进程均按真实 Mac 出生身份核对 group stopped，无模型、无真实账号；CLI 工具进程按自有 Popen 句柄确认结束。

## 3. E01/E03/E08 共同资源准入（A05/A08/A15/A23/A26 部分证据）

独立 Git HEAD 源快照及私有依赖/缓存、实际 AgentTaskService/AgentRunService/DelegationService/DirectoryQueue/ScheduleService/磁盘 SQLite；确定性离线驱动仅模拟原生 start/exit/interrupt/drain，测试候选窄包装通过既有 `attachCoordination` 进入真实服务路径，不是 M17 生产统一引擎。

| 判据 | 观察结果 |
| --- | --- |
| E01-R3-01 | 旧 M14 活跃子任务持有 active slot 时，新普通宿主任务即使已有同根 queued row，旧准入仍会将其取消并派发。既有委派队列不是全宿主写入准入，需要抽离 owner 领域。 |
| E01-R3-02a | 候选顶层写入适配先获取同一 DirectoryQueue；同物理目录别名一致，同根 FIFO、独立根可并行；委派和宿主重复收据不新增；实际 M16 定时入口接受收据与后续派发分离。 |
| E03-R3-02b | 离线驱动退出但 drain=false 时 active 与 waiter 保持，排队取消仅取消自己的资格，M16 仍等、独立根无影响。 |
| E08-R3-02c | 明确排空后同根顺序确为旧 M14 子任务、Workflow 候选、实际 M16 定时、M14 父任务通知；scheduled final completed、取消项未派发。 |
| E03-R3-03 | 磁盘重开的非旧委派 queued row 在旧 DelegationService 构造时被取消；单纯 attach 包装无法保证重启恢复。 |
| E01-R3-04 | 候选包装在 pre-run 获资格后，resolveLaunch 失败且尚无 actual run，turn failed 却遗留 active/runId=NULL、后继 queued。需明确 admission 的持久启动事务、未启动失败证明和恢复，不能靠超时或任意释放。 |
| E03-R3-05 | 真实 TaskService.stop 只打断指定 owner 一次，独立根零影响；turn interrupted 后等待 drain，明确证明后才释放并派发下一项。 |

[协调组原件/复跑入口](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/README.md)、[最终 5 tests/7 observations](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/attempt-004/result.json)、[实际 SQLite 行及完整性](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/attempt-004/sqlite-facts.json)、[独立重复](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/repeatability.json)、[清场](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/group-cleanup.json)。

attempt-001 私有源码快照漏 tsconfig.web.json 导致 0 测试（夹具失败，保留记录）；补全后 attempt-002 4 tests/6 observations，补主动取消后 attempt-003/004 各 5 tests/7 distinct observations 一致。3 项为实际观察到的风险边界，4 项为候选适配可行性。不是实际模型、多宿主并发、真实排空或正式生产 Worktree/共享准入集成证据。应直接抽离统一持久资源 owner，而不是将 M17 简单挂在旧委派域外层；启动前预热、业务原生工具、全局并发配额和真实模型还需独立核验。

## 4. E09/E08 真实旧 schema 与候选迁移（A16/A18/A28 部分依据）

实际生产 migration runner（仅适配 Vite raw glob/journal import 使其在 Electron-as-Node 下可运行，主体逐字一致），冻结全部 43 SQL migrations，经实际 better-sqlite3 在私有磁盘运行；表中为合成 M13/M14/M16 代表数据，不触碰用户旧库。实际 323 个旧 schema 对象，19 个代表旧表有数据，旧 124 张表数据/结构可比。

| 判据组 | 观察结果 |
| --- | --- |
| M01/M02 | 真实旧迁移全部应用一次，schema/ledger/完整性和外键检查，现有配置、运行、队列、定时等非终态历史落在真实表结构。 |
| M03/M04 | 事务中注入后段 SQL 失败和提交收据失败，均回滚 DDL、数据、ledger 至原逻辑摘要。 |
| M05/M06 | 候选扩展按真实迁移器应用一次，旧数据/schema/ledger 前缀不变；候选冻结修订、引用约束和幂等 operation key 通过。 |
| M07/M08 | 扩展后旧 SQL 约束仍拒绝重复 M14/M16 记录；数据库重开旧历史与 unknown 状态不变，新候选修订及 receipt 可查。 |
| M09/M11 | 较旧迁移器启动对新版 ledger 拒绝且不改数据；同 watermark 哈希不匹配也拒绝；独立的升级前备份可读。未验证新数据写入后的降级回滚。 |
| M10 | **已连接旧 SQLite peer 在升级前打开并准备旧 SQL，迁移成功后仍可实际执行兼容旧写入**；启动 watermark 守卫不能阻止此前已接入的旧连接。必须获得实际宿主独占维护权、确认旧写入方退出，才能执行迁移。 |

[11/11 实际结果](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/result.json)、[执行/复跑说明](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/README.md)、[重复性](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/repeatability.json)、[清场](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/cleanup.json)。首轮 9/9，独立重开新夹具再扩充到 11/11；首次依赖探测 esbuild 不存在，未启动产品测试，改用已安装 TypeScript 的 transpileModule、真实 runner 主体不变。全部 DB 句柄关闭并清理私有 fixture。此为实际旧迁移原语 + 最小候选 DDL，不等于生产 Team/Workflow schema 已定稿或完整兼容性回归完成。

## 5. 结论与下一步

- 原生验证从目录可见推进到 Codex 真实会话初始化及策略回执、Claude 真实 session 插件 inventory；同时实际证明 Antigravity 需要本地语言服务器与有效认证前置。模型实际用量、身份、真实 Skills 消费、跨模型独立性、模型工具权限仍未证明，不得拿本机目录或启动回执冒充。
- 共享队列方案不能简单包裹旧委派服务；现有普通任务准入、启动清理和 pre-run 占用必须作为开放设计问题收敛。候选队列适配验证了可行路径，但不能绕开统一后台资源领域。
- 迁移技术原语可行，但实际旧连接水位不提供排他写入；生产变更需先建立用户数据身份对应的宿主/迁移互斥门，再执行 schema 迁移，不自动降级已有新数据。
- 下一批需确认 D04/D05 的实际账号、模型、额度、隔离测试项目、是否启用严格跨模型模板、权限和保留策略。本轮只做无需模型消费的试验。实际模型请求及真实会话应独立受限；生产统一协调和持久化落地、完整真实软件研发闭环 E07、改造后的 E08 和正式打包 App 验收另需开发授权。

## 6. 复跑入口

真实原生探针从项目根执行，需已安装三个执行器、可用 macOS sandbox-exec、当前 native identity helper。新建独立私有根，拒绝用户日常凭据；不执行 model/turn/prompt/auth。

```sh
D="docs/里程碑/M17_多Agent编排"
I="$D/验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/input"
P="$D/技研/实验"
W="$(mktemp -d /private/tmp/m17-r3-native.XXXXXX)"
mkdir -p "$W/bin" "$W/attempt"
cp out/native/willyou-process-identity "$W/bin/"
python3 "$P/e05-executors-offline.py" --root "$W" --out "$W/attempt" --input "$I" \
 --codex "$(command -v codex)" --claude "$(command -v claude)" --agy "$(command -v agy)" --node "$(command -v node)" \
 --helper "$W/bin/willyou-process-identity"
```

协调组与迁移组按各自 [私有源码/依赖复跑说明](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-COORDINATION/README.md)、[迁移组说明](../验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/README.md) 执行，勿复用旧输出目录或用户数据库。三组真实技术结果和风险边界均保留，正式验收 0 条。
