# M17-A011 预检硬边界 · 原记录核对与现行本机复验

现行 Git 基线为 `feature/0.1.8` / `8acea80a7f27a85499dd20c9b18f88c815c0c067`，对应 M17 R1.0 / T2.0 / A2.0。原合同见 `docs/里程碑/M17_多Agent编排/验收/测试用例.md:50`，权威账见同目录 `执行与缺陷记录.md:465`。下表相对路径均从该阶段 `验收/证据/` 起算。源级完整对照见本交接的 `historical-source-comparison.json`。

| 原故障或对照 | 既有实际证据 | 可用范围 |
| --- | --- | --- |
| 原登记目录实体缺失 | `M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json:1257,3098`。独立 fixture 真的移除目录，原 prepare 的拒绝凭据交给 accept，仍同一 `configuration-unavailable` 拒绝，0 Run。`M17-M18_DEV08_20261208/DEV08-A-formal/private-test-only.patch:310` 再次通过实际物理缺失路径。 | 两轮的早期生产源与现行入口有实质差异。未覆盖本故障下退库、复位同一目录、原键精确回放及换键对照。该差额由本次独立 I 补上。 |
| 必要独立审查者不可用 | DEV07 同一原报告 :3098 留独立 case 的物理拒收据及 0 Run。DEV08 同一原补丁 :311 通过实际 Team service 禁用必要 reviewer 后精确原键 accept，0 WorkRun/节点。 | 这是本地 Team 配置硬拒；独立真实 reviewer/ACL 的 E/S 仍须原层核。 |
| Profile/model/offering/effort、完整必要方法 | `M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json:4282,4599` 与同目录 `private-test-only.patch:305`，分别切本地 catalog 条件，物理更改官方包的 CHECKS.md，准备/同键 accept 拒绝。offering 漂移还保留原准备/结算诊断、旧键 immutable、旧拒绝授权新键与受控正控，随后另开连接查原。 | Profile 的 provider/catalog fixture 与限定 synthetic 正控保持原证据层。DEV109 的实际方法恢复、原拒可授权重预检、SOP 服务漂移和 DB 锁后的原收据均属于 B023（`M17-M18_DEV109_20261209/README.md:21`），原裁决明确不外推 A011。产物冻结比较中 DEV109 的 native-qualification.ts 与现行不同。 |
| 硬只读/金额无实际证明 | DEV08 同一原补丁 :312 将缺只读证明和硬金额放入同一个受控故障，实际保存原硬 USD 策略、budget 诊断及同键拒绝；该条组合夹具不能独立证明系统 ACL。DEV114 原本机同实际 Opus Profile 在已证 SDK 短文本和真实客户端估算之后，独立真实生产 prepare 硬 USD1 拒，原键 accept 同拒，0 新 Agent/WorkRun/Attempt/Admission/BudgetOperation（`M17-M18_DEV114_20261209/README.md:21`，同目录 `independent-live/independent-live-projection.json`）。 | DEV114 继承 DEV113，本切片 15 个核心直接源与现行逐字相同。Profile 的准备候选/actor 明确受控，硬金额只是安全拒绝证据。原 A066 正式通过范围可用，不能转成 A011 硬只读/系统层或实际金额封顶。 |
| 现行宿主只读与写授权 | `M17-M18_DEV118_20261209/README.md:13` 记录原受理同事务批准、原写副本物理身份闭库精确核验，真实本机 Git 证据、保留只读/原生硬门。第 31 行仅将局部 I 并入 A011。 | DEV118 冻结核心源与现行逐字相同。限定已经批准的私有文档及已提交材料，真实 OS ACL/受管软件作者和其独立运行不由这些局部证明代替。 |
| 当前 U 软件回归 | `并行测试/M17-U01-20261209T092325Z-sqbckqok/README.md` 归档现行 8acea80a7 的测试。源码 `src/main/core/bots/plan-service.test.ts:189` 检查 Profile/官方包与尚未获 Native 资格的分离，:214 起有 A066 当前三个预算对照。 | 继承该轮 U 结论，复验未重复整个软件批次。 |
| 合法正向历史与本轮边界 | 单条正式账链接 DEV33a 等旧实包的严格 Opus 私有文档正向及 DEV40b 当时明确重资格。 | 证据依附各自实际已核宿主、适用动作与冻结包，本轮不上模型、无当前合格宿主正控，也未完成 A011 的 E/S。 |

## 本次新增 I

实际生产 `BotWorkService` 和 `BotPlanService` 在新 SQLite 创建现行确认稿和通过结构、成员与原意图校验的候选。保留真实持久行及摘要。使用现行 `BotLaunchService`、`BotNativeQualification`、`NativeDocumentWorkRuntime` 一条生产链。现成测试 fixture 仅提供预置本地 actor/task/turn/run 的合成身份与可用回调，不安装实际执行驱动，不给原生合格权限。

- 通过 rename 移走原登记目录，注册行不变。十个硬检查属于同一个 `ENOENT` 诊断，原拒 `configuration-unavailable`。把确切原 key、prepare ID、原意图摘要交给 accept，结果完全相同。原数据库仅新增一 prepare 和一 reject 事件，两者无 WorkRun，未进入宿主资格检查。
- 关闭原 SQLite 连接，在闭库期间恢复原目录并核同 device/inode、canonical 路径，重新创建服务和打开原 DB。lookup、同键 prepare、同凭据 accept 三条原结果完全一致，原 SQLite 行和事件逐字段保持。缺旧拒收据发新键直接拒绝、不占键；以新键持旧 accept 凭据明确拒绝。宿主资格检查与受理均未触发。
- 同个新键显式引用旧拒收据后才能创建另一候选；实际新检查收到了复位目录的物理身份、确认原计划通过，因本机隔离 fixture 没有合格 Profile 继续安全拒绝。只能按该轮负向对照计证。新旧两条唯一拒绝回执，新增 WorkRun、Attempt、Node、Snapshot、Admission、BudgetOperation 均为 0；1 个预置合成准备 Task/Turn/Run 原行数不变。
- 最终独立 1 / 1，0 失败、0 跳过。前两次为测试自用的列名和原始 JSON 顺序断言修正，保存原红及原测试字节。无共享代码/正式账编辑。暂存/归账由协调者复查。整例新增通过 0。
