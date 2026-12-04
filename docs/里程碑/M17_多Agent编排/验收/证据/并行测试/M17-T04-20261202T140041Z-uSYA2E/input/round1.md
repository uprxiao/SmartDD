# M17 开发前技术专项：2026-12-02 第一轮

**依据：** [R0.3](../需求.md)、[T0.3 冻结历史](历史/技术方案_T0.3_20261202.md)；原始冻结输入与 [SHA256](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/input/SHA256.txt)。
本轮用户授权在原型评审期间先研究验证；未获正式开发授权，无生产文件改动，不调用真实模型或第三方业务系统，不安装 App。现行技术建议见 [T0.4](技术方案.md)。

## 1. 基线、方法和边界

- 2026-12-02，`feature/0.1.8`，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，现有生产源码与 HEAD 一致；Darwin 25.6.0 arm64、Node 22.23.1、Electron 42.11.14、Vitest 4.1.11、Python 3.11.9、Apple Git 2.50.1。
- 三人分工：协调者运行现有组件、宿主原语与原生目录探针；两个独立执行者分别验证候选 SQLite 契约和实际 Git 工作树。各自私有临时根、独立 HOME、数据库与缓存；不使用用户日常配置。无共享 UI、无外部账号操作、无正式构建。
- [轮次与资源回执](../验收/并行测试/轮次/M17-T03-20261202T123300Z-QTfSp5/轮次记录.json)、[证据清单与哈希](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/manifest.json)。既有测试、实际原语、候选夹具、原生接口与正式用户用例分开统计；本轮不新增任何整条正式验收通过。

## 2. E01：共享执行底座（相关 R02/R05/R06/R09/R11，A05/A08/A10/A15）

| 验证 | 实际结果 | 边界 |
| --- | --- | --- |
| M14/执行底座现有 5 个测试文件 | 109 通过、1 跳过（超过 61 秒审批等待的可选用例） | 既有实现的组件/集成夹具基线，非 M17 集成通过 |
| E01-P01 宿主独立任务 | 真实 AgentTaskService/AgentStore/AgentRunService、磁盘 SQLite；宿主建立无父会话任务，system 来源入队；相同 ID 与输入键返回同一 turn，原 task/run/turn 持久化；DB 重开后不再启动第二次 driver | 确定性假 Driver；未验证真正的工作流编排启动事务或模型调用 |
| E01-P02 目录准入 | 普通任务 ID 可进入现有 DirectoryQueue；两个写入者同根，第二等待；重开仍为 active/queued；不完整排空拒绝释放，完整证明后 FIFO 转移 | 排空证明由夹具构造，非 OS 真实进程；也未接入 M14 与普通工作流一起竞争 |
| M16 原子接受定向测试 | 3 通过，126 其他测试按选择器未执行 | 宿主原子接受 / 回滚既有实现可参考；非 M17 的事务实现 |

证据：[协调组结果、源文件哈希、原日志](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-HOST-SKILLS/attempt-001/result.json)。探针：[E01](实验/e01-host-worker.probe.test.ts)。

**源码结论与设计选择：**

- 不需要常驻父 Agent 或伪造 MCP 调用。现有 `AgentTaskService.create(clientTaskId)`、`enqueueHost`、`AgentRunService` 可承担 Worker 生命周期；已有幂等任务 ID/输入键不等同全业务意图幂等，须校验计划版本和规范化请求摘要，防止同键不同内容被误认。
- M16 `acceptScheduledOccurrence` 在同一宿主事务中实施 ledger 校验、接受 turn、持久记录，并提交后 kick，可复用该模式。M17 的确认和派发需共同收据、确定宿主任务身份及恢复路径。
- 当前 `TaskCoordination` 仅一个挂接点，`DelegationService.usesWriteQueue`/准入/恢复受委派行约束；`maxChildren` 不覆盖独立工作流，`GitWorkspaces.finalize` 写委派 attempt。底层队列可复用但不能直接平行搭另一套锁；须抽离统一资源拥有者、共享配额/准入与回执关联，纳入普通会话、动态委派、定时和工作流；先做兼容迁移验证。
- 现有可信只读仅针对特定 Codex provider 形态；严格只读不得经通用写申请或提示约束升级，不满足即阻塞；持久资源占用必须由宿主证明排空才释放。稳定版本与实际资源权限仍需集成验证。

## 3. E05：节点级 Skills（R03/R06/R12/R17/R18，A03/A11/A17）

| 验证 | 实际结果 | 边界 |
| --- | --- | --- |
| 现有 Registry/Projection/discovery/profile/wiring 5 个测试文件 | 117 通过 | 原功能基线 |
| E05-P01 同项目两次独立运行 | 真实库的 selected(cwd) 选集相同；Codex 共享链接，改源后旧链接读到 V2；Claude 项目插件按 runRoot，托管全局路径可共享；Antigravity 私有目录仍链接原件 | 没有节点 allowlist 或不可变内容快照 |
| E05-P02 原项目与真实 Git worktree | 两目录 HEAD 相同；独立 worktree 中 Git 跟踪的原生项目 Skill 存在，Registry 仍遗漏原项目纳管的强制规则（只剩全局项） | 项目规范作用域不能以工作目录等同 |
| E05-P03 候选私有冻结包 | 按稳定 ID 选择角色、节点 A/B、项目必需规则；应用内容摘要冻结，原件与引用变化不影响旧拷贝；缺失必需项阻塞；普通原生 Skill 仍可被发现 | 实际文件/宿主 discovery，不是 Agent 执行或排他沙箱 |
| E05-N01 原生 Codex 目录 | 本机 Codex CLI 0.171.0；同一共享 fixture 项目、两个独立私有状态/进程，仅调用 initialize/skills/list/skills/extraRoots/set；A/B 各准确登记 3 个指定 Skill 及私有路径，另一节点的 Skill 不出现；原有项目原生 Skill 仍启用；两进程退出码 0、夹具已删除 | 无 thread/turn、无模型调用、无真实账号或业务内容；未验证严格只读中的实际模型消费 |

证据：[E05-P 日志与摘要](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-HOST-SKILLS/attempt-001/result.json)、[真实原生目录结果](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-HOST-SKILLS/attempt-001/e05-native-result.json)。探针：[宿主真实作用域](实验/e05-skill-scope.probe.test.ts)、[Codex 原生目录](实验/e05-native-catalog.py)。

**设计选择：** 不再把共享 `.agents/skills` 动态编辑当节点隔离。将原项目来源身份和 Worker 执行目录分开；启动预检按 ID/来源/版本解析三层选集（强制规范不遗漏，同名冲突阻塞），冻结各 Skill 全部必要文件和摘要，独立尝试引用该包。Codex 已有 driver 的 `skills/extraRoots/set` + `skills/list` 核验路径，真实 CLI 探针也通过，优先复用而非自造加载器；该方式是对指定集合的加载确认，而非禁止其他原生 Skill。M13 正常管理和用户原件保持不变，不改全局开关或共享目录。Claude 的 run 私有 plugin、Antigravity 的 private-directory 适配可作为候选，但各自实际原生目录/模型消费、同名与版本兼容仍需验证。项目规则与节点 Skill 的强制可用性必须在实际执行器验证；现有 `wiring.ts` 对可信只读委派不执行 managed skill projection/扩展，不能为了加载 Skill 放宽它。研究受授权的不可变文档引用或其他只读原生加载方案；不能证明约束则阻止该节点。版本兼容、真实模型身份、官方候选许可和分发仍未定。

## 4. E02/E03/E04：DAG、恢复、证据（相关 R05/R07/R08/R09/R19，A04/A05/A06/A07/A08/A19/A21）

独立实际 SQLite 文件（WAL、外键、唯一约束、事务、双连接竞争及独立进程重开），自建最小候选 schema，**6/6**：

| 判据 | 观察结果 |
| --- | --- |
| L01 | 未确认、旧计划修订/摘要不匹配均拒绝派发，无 Ticket/Attempt 副作用 |
| L02 | 递归/重复/环/悬空拒绝；注入真实事务中途错误，所有展开记录回滚 |
| L03 | 同一确认/派发/成果收据重复不增加记录，摘要变动拒绝 |
| L04 | 两独立连接争抢同一尝试只有一个获得；前置缺失、过期拒绝；合法前置确切版本通过 |
| L05 | 独立进程重开保留原未知尝试、key 和占用，禁止重复启动和无证据成功；核实原操作后才释放 |
| L06 | 局部返工 A 保留独立 B 成果，受影响 C 及集成旧证据失效，缺证据/失败仍不放行 |

[真实 SQLite 结果](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-LEDGER/attempt-001/result.json)；[可复跑夹具](实验/e02-e03-e04-sqlite.py)。用实际事务证明方案可行，不宣称候选表就是正式迁移：收据、产物、测试/评审版本为明确合成令牌；没有真正的 Agent、OS 排空、真实集成与模型独立性验证。建议在宿主事务内保存确认摘要与展开、唯一 attempt/receipt，派发由 durable claim 推进；未知必须核对同一实际运行，不能因退出或重启猜测完成。证据使用版本身份、真实来源及适用范围，不以状态文字当证明；明确新版本的依赖影响范围和只重做受影响成果。

## 5. E11：真实 Git（R06/R08/R15/R19，A05/A06/A12/A20）

独立执行者两次实际 Git 夹具运行，各 **11/11**，两轮关键提交 SHA 一致。

- 冻结源 commit 后主分支继续提交且带 staged/unstaged/untracked 数据；本次运行专属集成、T1/T2 均仍从确定的旧 SHA 启动，相互独立；并行工作的真实时间区间重叠。第三个依赖 Ticket 必须从包含全部已接受前置的确定集成版本创建，不从漂移 HEAD 自动取最新。
- 真 merge 冲突退出码 1、MERGE_HEAD 与 unmerged index 存在，关卡拒绝。显式处置后产生新集成版本，旧测试/评审版本即不匹配。建议首期使用保留祖先关系的 merge；如采用 cherry-pick/rebase，须建立明确来源到集成成果的证明，不能仍按祖先判据。
- 两个独立 detached 验证工作树从相同最终 SHA 创建，当前输出 SHA256 一致。保证输入版本一致，不表示独立模型评审已执行，也不表示实际强制只读。
- 实际检查主目录 HEAD/分支、索引字节、staged/unstaged diff 与私有/未跟踪文件保持原样；每轮 8 个夹具工作树均清理，无推送/真实仓库修改。

[真实 Git 实验记录](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-GIT/README.md)、[两轮对照](../验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/M17-T03-GIT/repeatability.json)、[可复跑脚本](实验/e11-git-worktree.py)。E11 本地原语可行，M17 真实 Worktree 服务、集成授权/冲突交接和宿主证据链仍需实现及验证。

## 6. E08/E09/E10 和后续

- E08：既有 M16 store/workspace/f38-native-node/schedule-acp-regression 四文件 39 通过，另有上面的 M14/M13 定向基线；此次生产代码未改，不能代替统一协调修改后的完整回归。
- E09：尚未执行真实 Team/Revision 迁移与持久化；E02 的候选计划账本只证明部分原子性和版本边界。
- E10：已有 Profile revision/模型目录组件基线，但真实模型端身份（含不透明路由）、各 Profile 的可用性、硬访问能力及二次预检未执行。严格跨模型条件未知即阻塞，不以显示名/不同 Profile 或合成 ID 宣称不同。
- E06 禅道后置。E07 真实软件研发闭环、全宿主协调/恢复、实际证据和打包 App 验收未执行。下一步先在不改变生产边界的专项中验证实际统一准入与生命周期、各真实执行器 Skill 加载/权限、团队/定义持久化设计，再与用户评审 D04/D05 的权限、真实测试项目、模型、预算和正式开发范围。

## 7. 复现说明（从项目根）

当前证据保留原运行日志，`.gz` 可用 `gzip -dc` 解压；原始哈希见各清单。先核对 HEAD 与冻结输入；仅使用专属新临时根，不连接日常 HOME / 模型。组件 runner 用 `scripts/run-tests.mjs`（Electron Node，Vitest），每组 `--maxWorkers=1 --reporter=verbose`，私有 HOME/TMPDIR/缓存和清洁环境；测试文件路径、选测名及结果记录在对应原始日志。定向 M16 原子接受用 `-t 'commits the actual task turn|skips a scheduled attempt|rolls back actual acceptance'`。

```sh
D="docs/里程碑/M17_多Agent编排"
W="$(mktemp -d /private/tmp/m17-probe-replay.XXXXXX)"
mkdir -p "$W"/{home,tmp,cache,native}
P="$D/技研/实验"
I="$D/验收/证据/并行测试/M17-T03-20261202T123300Z-QTfSp5/input"
env -i PATH="$(dirname "$(command -v node)"):/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
  HOME="$W/home" TMPDIR="$W/tmp/" LANG=en_US.UTF-8 WILLYOU_TEST_CACHE_DIR="$W/cache" \
  node scripts/run-tests.mjs --config "$P/vitest.probes.config.mjs" --maxWorkers=1 --reporter=verbose
python3 "$P/e02-e03-e04-sqlite.py" --input "$I" --output "$W/ledger"
python3 "$P/e11-git-worktree.py" --input "$I" --out "$W/git"
# 仅本机原生目录；将路径设置为已核对的本机 Codex 安装，不运行 Agent 请求
python3 "$P/e05-native-catalog.py" --codex "$(command -v codex)" --private-root "$W/native" --result "$W/native/result.json"
```

私有根独占；脚本仅清理自己创建的测试夹具，保留结果。所有结论限于已列的判据、实际版本和层级。
