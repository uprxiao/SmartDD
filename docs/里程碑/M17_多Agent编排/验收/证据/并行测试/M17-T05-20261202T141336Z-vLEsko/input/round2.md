# M17 开发前技术专项第二轮（2026-12-02）

**范围：** 用户在第一轮和独立复核后要求继续补充验证、做扎实一些。对应 [R0.3](../需求.md)、[T0.4 冻结历史](历史/技术方案_T0.4_20261202.md)、[A0.3 冻结历史](../验收/历史/测试用例_A0.3_20261202.md)、[缺项复核](../../../review/review-20261202-2158.md)。现行候选 [T0.5](技术方案.md)、[A0.4](../验收/测试用例.md)；未确认的权限、预算、实际模型/平台和产品规则继续列 D04/D05，未开始生产开发。

## 1. 执行基线与证据

- 分支 feature/0.1.8，HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7。src 与 HEAD 一致；不改变 App/原型/用户配置。macOS arm64、Node v22.23.1、Vitest 4.1.11、现有 Mac process identity helper 原件摘要 `b81af6aa57dc66626ba23e08582a42e778cf078d7c032b1a77e6b98effbf929c`（私有拷贝）。SQLite 候选 Python 3.14.5/SQLite 3.53.1，Git 夹具 Python 3.11.9/Apple Git 2.50.1（以各结果为准）。
- 三 Agent 分组：协调者既有宿主组件＋真实 OS 子进程/本地协议夹具；独立执行者一实际 SQLite 候选契约＋独立进程；独立执行者二真实本地 Git 及实际测试子进程＋候选证据判据。各自私有 HOME、数据库、工作树与缓存/临时路径，轻量组并行，未启动打包 App、外部模型或账号，不处理日常凭据、远端和真实用户项目。
- 轮次 [M17-T04-20261202T140041Z-uSYA2E](../验收/并行测试/轮次/M17-T04-20261202T140041Z-uSYA2E/轮次记录.json)，[冻结输入 SHA](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/input/SHA256.txt)、[生产输入与 helper SHA](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/input/production-input-sha256.txt)、[证据清单](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/manifest.json)。
- 最终新增 **35 个独立技术判据有实际结果：宿主 6、候选账本 9、真实 Git/测试与候选 Evidence 20。** 这是各组最终唯一技术判据数，不是正式 A0.4 用例通过率。首跑红测/候选设计口径修订及复验均保留；候选账本与 Git/测试用归档输入和相同脚本在新私有运行目录独立复跑，完整判据均一致，Git 集成 SHA/tree 和失败 bundle SHA 一致，[重复性对照](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/repeatability.json)；不增加技术判据数。归档原始日志按仓库忽略规则用 .log.txt 保存，字节 SHA 不变，原清单与改名记录一并留存。不将已观测风险称为已解决的生产问题。全部正式 I/E/S 用例仍未完成。

## 2. E01/E03/E04：既有宿主与真实进程（A22–A24/A15 的部分依据）

实际 AgentTaskService、AgentRunService、AgentStore、CodexAppServerInstance、磁盘 SQLite、MacProcessIdentityReader；以真正的独立 Node 子进程提供确定性 JSONL 本地协议对端，不需要外部模型。真实协议、DB 行、数值退出、进程出生身份及停止状态实际观测。对端采用固定输出和普通测试命令请求，不执行模型或实际工具动作。

| 判据 | 实际结果 | 适用边界 |
|---|---|---|
| E01-R2-01 | 宿主 system input 创建 task/turn/run；pending 审批来源实际关联 task/run/generation/turn；跨任务、旧 revision、重复回应拒绝；原对端收到一次 decline、另一个有效请求收到一次 accept；重复同收据不增加 turn；正常收尾后真实进程组 stopped。 | 实际既有宿主/驱动协议，测试调用者模拟决定，不是真人授权、未验证工作流审批 UI/Run 状态映射。 |
| E01-R2-02 | 实际驱动发送 sandbox=read-only、approvalPolicy=never；本地协议提出写/权限型请求收到明确拒绝，宿主 request 表零新增。 | 只证明驱动配置与协议守卫，非真实 Codex sandbox、Claude/Antigravity 或强制只读实际工具执行。 |
| E03-R2-03 | 准确匹配本轮自有进程出生身份后故障注入其异常退出；实际 turn failed、请求 retired、同 receipt 重复不重派，其他任务无回合，真实组 stopped。 | 是 Worker 对端进程退出，非整个 App/宿主崩溃；不能把已观测失败当未知恢复的全覆盖。 |
| E04-R2-04 | 真实 ownedWorkspaceCommand 分别取得正常退出 0、非零退出 7 和超时 -1（实际 stdout/stderr），不能以文本代替退出码。 | 当前宿主命令原语，非生产测试 Evidence 管线。 |
| E04-R2-05 | 对该宿主命令创建的实际子代取得出生身份，命令完成前观测 running、宿主回执返回时观测 stopped，实际输出及退出 0。 | 只验证本机可核实的自有组，未知或复杂业务排空仍未测试。 |
| E03-R2-06 | 在隔离数据库中保留一个实际运行中的子进程，另一 DB 连接提前调用既有 orphan 恢复原语；观察其将旧 Run 标 orphaned、turn 标 unknown、退役审批，而对端仍 running。其后由原测试宿主正常关闭验证停止。 | 证明该原语需要**先获得宿主独占推进资格**，不是证明两个实际 App 已能启动或宣告线上缺陷；M17 必须在恢复入口之前明确所有权。 |

原始 [最终 result/6 判据](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-004/result.json)、[原始 Vitest 日志](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-004/vitest.log.txt)、[实际 SQLite 行](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-004/sqlite-facts.json)、[清场](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-004/cleanup.json)。脚本：[探针](实验/e01-native-lifecycle.probe.test.ts)、[本地离线 JSONL 对端](实验/e01-local-appserver.fixture.mjs)。

- [attempt-001](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-001/result.json) 初次 2 通过、2 红：驱动把数据库 requestId/origin_json 的原始字段错误地当作 pendingRequests 的显示投影，导致读到 undefined；私有 DB 快照仍保留真实记录。原因定位后按原请求 ID 查询原始行，同一判据 [attempt-002](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-002/result.json) 2/2 变绿，不误记为产品红。
- [attempt-003](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-003/result.json) 增量增加真实后代排空和宿主所有权前提，2/2；最终同一源码整体 6/6，全部自有对端已按准确 PID/身份或句柄核对退出。

## 3. E02/E03/E04/E09/E10：候选持久合同（A22/A23/A25/A28 的部分依据）

实际持久 SQLite、事务与独立 Python 进程；**候选 schema/策略**，不是生产数据库迁移或模型调用。第二轮最小领域状态判据：

| 判据 | 实际结果 |
|---|---|
| C01 | 4 个独立进程争取运行推进所有权，只有一个拿到 epoch；未经证明退出拒接管，旧 epoch 不可写。 |
| C02 | 独立进程已在第二 SQLite 写入操作收据，宿主观察丢失；同键重复只返回原状态，同键异意图拒绝，只读核对到 dispatch-confirmed；尚未业务完成，后续新派发与结算仍拒。 |
| C03 | claim 后未获得可证明操作回执，跨进程恢复保持 unknown、不自动重发。 |
| C04/C05 | 模拟宿主决策绑定 Run/Attempt/plan revision/作用域；非宿主来源、错 Run/Attempt/scope、重复消费、拒绝/过期/取消/旧 revision、严格只读提升均拒。 |
| C06/C07 | 合成计量回执幂等、同键异值拒；已知上限/次数达到后拒新派发；未知持久为 null（不是零）并阻止新派发。 |
| C08 | 新旧最小配置修订独立，历史引用不被编辑/删除，历史仍读冻结旧值。 |
| C09 | **风险实证**：已用 9/上限 10 的情况下派发，实际合成新增 5 后累计 14，下一次才阻塞。仅派发前检查并不是真实成本硬上限；必须另设计可证明的在飞限制或明确呈现实际限制。 |

[最终 9/9 原件](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-CONTRACT/attempt-002/result.json)、[复核/清场](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-CONTRACT/attempt-002/cleanup.json)、[脚本](实验/e02-e03-e04-e09-contract.py)。每轮实际 6 个本地子进程，按句柄退出；最终 SQLite integrity/foreign-key 校验，私有运行库清理。初次 [attempt-001](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-CONTRACT/attempt-001/qualification.json) 的 C02 虽断言通过，复核发现将“派发收据确认”误当业务完成；冻结首轮原结果，修订候选合同明确 dispatch-confirmed 非业务完成，再次实际运行 9/9。两轮证据独立通过哈希核验。不证明真人审批、实际 provider 计量、生产所有权恢复、实际配置持久化或跨平台实现。

## 4. E04/E11：真实测试及多 Run Git 版本/归属（A24/A26 等的部分依据）

真实本机 Git + 独立测试子进程，宿主候选脚本启动并捕获具体命令、实际数值退出、必要用例 ID、输出和摘要，使用只含合成业务的私有项目；证据门仍为候选算法，非生产安全契约。

| 判据组 | 实际结果 |
|---|---|
| E04B（13 项） | 6 组真实测试进程：完整 5 条/exit 0 通过；零用例/exit 0、只跑 1 条/exit 0、含跳过必要用例/exit 0、完整执行但失败/exit 1 均不通过；旧规格、策略、集成版本、其他 Run/Attempt 以及仅 Worker 成功声明拒绝；新集成版本真实重跑完整测试通过。核验实际测试代码、策略、结果摘要。 |
| E11B（7 项） | 同一离线 Git 仓库内创建 Run A/B 各自集成与 Ticket worktree，自各版本提交并独立集成；同分支重叠 checkout 实际 Git 拒绝；跨 Run 清理候选归属检查拒绝，A 清理不删除 B；B 失败版本保留为 Git bundle，实际离线恢复并核对 SHA/tree/content；原始用户夹具主分支/HEAD/index 字节、staged、unstaged、untracked 始终不变。 |

[最终 20/20](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-EVIDENCE/attempt-001/result.json)、[120 条实际命令日志](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-EVIDENCE/attempt-001/commands.jsonl)、[测试执行回执](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-EVIDENCE/attempt-001/host-receipts.json)、[失败快照 bundle](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-EVIDENCE/attempt-001/failed-snapshot.bundle)、[清场](../验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-EVIDENCE/attempt-001/cleanup.json)，[脚本](实验/e04-e11-evidence.py)。所有实际执行进程结束，夹具仓库/工作树清理且失败快照作为证据留档。双 Run 同时存在、操作顺序交错，**未测试同时写入时的 Git/宿主竞争**。没有真实独立模型评审、正式 workflow Gate、产品级清理/访问保证。

## 5. 结论及剩余验证

- 本轮从只有候选账本与 Git 格式的证据，推进到实际宿主 API/真实进程与实际测试执行的回执证据，暴露了宿主所有权前提、派发收据和真实业务完成必须分离、预算入场式检查不保证硬上限三个结构性问题。现行 T0.5 提出候选运行/授权、证据生产、计量、并发、清理及迁移合同，A0.4 补实际可判定用例；不改变现行 R0.3 产品边界。
- **未闭环**：E01 统一 M14/M16/普通任务与 Workflow 的生产共享协调；E03 真实第二 App/宿主重启与恢复；E05/E10 实际可用账号/模型、各真实执行器 Skills 消费、强制沙箱、真实用户授权与跨模型证据；E09 生产团队/定义、数据库迁移；E04/E11 正式证据管线/真实业务 Git 并发；E07 真研发闭环；E08 改造后回归及全部打包 App 验收。不能用实验候选通过代替这些任务。
- D04/D05 需确定测试账号/执行器与明确消费限额、实际 Git 测试项目；严格跨模型官方模板默认、预算可计量/不可计量策略、同项目 Run 并发、退出/回收规则由用户评审。不需要真实账号的部分已先执行，不启动任何支付调用或正式生产改造。
- 下一批按“已批准的小型隔离真实模型与实际 Skills/只读/身份证据 → 统一协调实际最小集成 → 单 Ticket → 多 Ticket 与失败恢复”推进。模型及账号费用前置确认后再做，不把概率或提示当成证据。

## 6. 复跑

从项目根，只使用新的独立根，核对冻结输入和生产输入哈希（候选脚本不能覆盖旧结果目录）。现有 helper 复制到私有根，勿复用日常数据/真实模型。

```sh
D="docs/里程碑/M17_多Agent编排"
I="$D/验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/input"
P="$D/技研/实验"
W="$(mktemp -d /private/tmp/m17-r2-replay.XXXXXX)"
mkdir -p "$W"/{home,tmp,cache,bin,ledger,git}
N="$(python3 -c 'import os,shutil;print(os.path.realpath(shutil.which("node")))')"
cp out/native/willyou-process-identity "$W/bin/"
env -i PATH="$(dirname "$N"):/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
 HOME="$W/home" TMPDIR="$W/tmp/" LANG=en_US.UTF-8 WILLYOU_TEST_CACHE_DIR="$W/cache" \
 M17_PROBE_PRIVATE_ROOT="$W" M17_NODE="$N" M17_PROCESS_HELPER="$W/bin/willyou-process-identity" \
 "$N" scripts/run-tests.mjs --config "$P/vitest.probes.config.mjs" "$P/e01-native-lifecycle.probe.test.ts" --maxWorkers=1 --reporter=verbose
# 候选账本脚本自行创建独立 SQLite 夹具/操作收据，并清理。
mkdir -p "$W/ledger"/{home,tmp,attempt}
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$W/ledger/home" TMPDIR="$W/ledger/tmp" \
 python3 -B "$P/e02-e03-e04-e09-contract.py" --input "$I" --output "$W/ledger/attempt"
# Git 脚本自建无远端夹具，保留证据并只清理当前私有根。
python3 "$P/e04-e11-evidence.py" --private-root "$W/git" --input "$I"
```

以已归档判据/原始输出为准；若脚本要求独占输出目录，按实际参数重新建立新的空路径，不覆写旧 attempt。R0.3 的原规则/原型未改，正式验收 0 条。
