# DEV36a 独立 B：原已发行 UNKNOWN 与实际成员槽安全排空分离

- 冻结 manifest 4cb4c96e88744d5d0dcac1bd1d93a49449721832868df9a30a3904f760b5648c，339 项具体 SHA 前后无差；只写独立私有夹具、证据，无共享源码/公共账/Git 修改。
- 初次 stage1 1/1；stage2 真实夹具红：budget.settle 实际返回 operation view，而私有断言误取 .operation。旧原物理 DB 已正常关闭、实际原 budget UNKNOWN / admission UNKNOWN / Run stopped；原 active 字节复制仅作只读证据，旧 red 保留。未修生产。
- 新物理 root 仅修上述 DTO（同业务断言）：stage1 1/1，stage2 1/1，两个正常独立测试 worker，0 真实供应商进程，0 E/S。
- 每组旧宿主已实际正式受理 Work、原同成员 child/attempt/turn 发行、实际封存文档但未验证；另独立 P2 准备回合无正式 attempt/WorkRun。旧 worker 仅有受控 adapter，不伪造 terminal，关闭真实 SQLite；新 worker 重开同一实际原物理 inode，实际 AgentStore.recoverOrphanRuns、BotWorkControl.recoverAtStartup、recoverCapabilityRuns 和实际 BotHostWorkRuntime.reconcile。
- 受控 supervisor 提供 CLI 和 bridge 已登记 ACTIVE 及随后身份观测（无真实原生/OS 证明）。生产恢复原子写真实行：旧 owner 未核→无变化；CLI stopped、bridge unknown→orphaned；全部登记停止→stopped/HOST_INTERRUPTED，实际原 M14 turn UNKNOWN。

## 实际负向与正向

- **15 项直接否决**：旧 owner 未确认、登记 bridge 未确认、原实际预算尚无 UNKNOWN 收据、错合法原 turn、错合法 terminal receipt、错原 Run、错 member、非私有共享资源证明、group 查询缺失、仍运行后代、矛盾 stopped group、登记身份 unknown/running、返回精确身份数量不足、原 business busy。每次实体槽保持 UNKNOWN、原释放事件未增加。
- 附加：错实际 task 和同 owner observer 拒；P2 未关联正式 attempt/WorkRun 的准备原回合即使所有登记过程已证停、预算 UNKNOWN，仍保持 UNKNOWN，不能借私有委派规则释放；独立实际普通 DirectoryQueue active 原样，非私有排空拒，无错误释放。
- 正确原 owner/Run/Task/turn、真实原 terminal receipt 和预算 UNKNOWN、精确原 CLI/bridge 全部停、group stopped 空、业务已清后：生产 Host reconcile 真实释放实体成员槽；reason actual-drain-verified-original-result-unknown、一原释放回执，重复同原回执不新增。
- 原 attempt UNKNOWN、M14 turn UNKNOWN、budget UNKNOWN（token/费用/估算 null）、Work awaiting-continue、gate BLOCKED；原 native issue count 3→3、原 task/key 唯一未换，原排空前/后均不可显式继续，原 claim/reattempt 无新发行。
- 另一同项目同稳定作者的真实正式 Work 在原槽仍 UNKNOWN 时原独立委派已受理 queued（自己的原 Task/Turn、0 budget/Run），原槽正向核证后同原 Turn 自动取得；实际宿主文档封存、实际确定性检查、原交付请求与收尾后 delivered。原 UNKNOWN 和其他独立物理目录占用无变化。
- 原目的是补 R33/R09 及相关 A055/A056/A059/A060/A063/A067/A106/B046 约定的软件子合同。新增完整正式用例通过 0。真实 provider/合格原生系统/实际 App 操作及原正式全部故障时点未核；受控观察不计 S、未使用真实账号、外网、日常 App 或协调者工作现场。

## 证据和资源

两轮实际旧/新 worker 均退出；4 个实际记录 PID 仅 existence 核对全 ESRCH。两原私有物理 DB 全部关闭无 WAL/SHM，integrity/FK 全绿；同原 inode 核验、原 active byte 复制及后验 immutable 只读前后 hash 一致。原物理数据留独立私有根，不入公共归档。见 coverage-dev36a-r33-b.json、post-close-source-physical-audit.json、evidence-whitelist.json。
