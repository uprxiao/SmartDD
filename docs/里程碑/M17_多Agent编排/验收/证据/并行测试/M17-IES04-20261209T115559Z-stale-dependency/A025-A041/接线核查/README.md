# A041 生产接线核查

`feature/0.1.8`，HEAD `8acea80a7f27a85499dd20c9b18f88c815c0c067`。本轮只核源码与保留证据，没有重跑旧系统实验或调用账号、模型、外网。

## 结论

当前缺一个正式、受限的宿主软件验证执行器，并缺它的授权、原始进程与报告收据接线。普通 M14 命令、Claude host-only 文档模式和 M15 浏览器脚本运行器均无法作为即插即用的独立软件复核适配。macOS 最窄接线可以沿用已有子进程和系统 Seatbelt 路线。无需先另建守护进程、申请系统提权或采购外部组件；仍要实现固定的验证适配并在正式打包环境重新证实隔离。该方式沿用 M17 R06/R13/R19/R28 和 T2.0 §5.5 的只读原版本、隔离 scratch、限定命令、独立角色和可信收据。通用 Shell、隐式下载及未核其他平台的运行权限不在最小范围。

| 环节 | 已有生产能力 | 剩余边界 |
| --- | --- | --- |
| 目标 SHA | `M14GitArtifactAuthority.verifyGit` 核真实作者 Work/Attempt、物理工作副本、所属仓库、原分支、实际 clean HEAD、原变动/集成输入。`BotProjectSnapshotInputs` 按 commit/blob 获取节点授权的准确普通 UTF-8 文件。 | project snapshot 是文本投影，无可执行快照、scratch 与过程收据。Host 须从正式当前 `ArtifactVersion` 的已核 Git 候选派生独立物理树并保留 commit、tree、内容摘要及原作者工作副本前后事实。宿主文本候选有独立来源，原 Git authority 明拒将其替代原作者候选。 |
| 系统运行原语 | M15 已在生产 `BrowserScriptRunner` 使用 macOS `sandbox-exec` default-deny、Node 权限、固定 worker、清洁环境和限制 IPC。D22 研究及后续私有实测已验证 SHA 冻结、scratch 正向、保护域写真拒。 | 浏览器适配只给受限浏览器 IPC 和只读根，无软件项目生产入口或 scratch。M13 插件沙箱与项目文本候选 Git checkout 管的是其他资源，其中 `allow default` 策略不能作为专业只读判据。D22 的旧约束与报告信任结论分别有局部边界，无可直接复用的正式入口。 |
| 命令原始事实 | M14 `TimelineProjector` 保留 Codex 原生字段来源。`M14EvidenceAuthority.commandObservation` 可以主进程读取原原生 item；目录可展示经核类型、完整性和受限哈希。 | `nativeCommandObservationSchema` 明确不证明物理快照和软件判决，当前真实整数退出及命令字段只支持 `codex-native-fields-v1`。Claude/ACP 标为 `unsupported-driver`。正式 Work 目前为 Claude host-only，模型入口仍不放行项目 Shell。软件 assessor 当前只能接受 `m14-item:` 的 Codex 观察和另行验证的 launch/terminal capture，二者与拟新增独立宿主子进程不是同一来源。 |
| 持久与展示 | `BotEvidenceService` 已核实际角色/Work/Attempt，持久 `operationRef`、proof SHA，当前 Gate 会重新核 retained 证据。已有 `author-self-test`、`actual-test`；成果页展示检查状态、目标版本、报告及证据 ID，历史与当前分开。 | `composeM14Evidence` 当前语义来源为 `DocumentEvidenceAuthority`，原操作目录只列 raw M14。没有软件 verifier 的原始报告发现、可信软件摘要/原件读取入口。可在已有成果质量与尝试详情增量展示，应用不能输出不受权文件路径、原始秘密或把旧摘要当当前证据。 |

## 最小实施顺序

1. 在 Host 内增加窄的验证授权。以当前冻结 Work/Attempt、实际角色、现行维度/用例版本、当前普通 Git 成果和固定 runner/配置/报告版本为准。复用 `BotHostTools` 已有真实主进程动作前读取与准入门，只收宿主预发的验证引用或原请求键。Host 有限地解析运行条件，模型不选命令、路径、环境、判决或权限。预检应能区分精确作者软件验证、独立代码复核的技术验证和独立 QA，分别核 role 和适用合同。
2. 通过原 Git authority 核准发布的当前实际候选，再生成只读快照及独立私有 scratch。验证启动/终态的目标 commit/tree/内容、真实物理范围、固定 runner 与报告生产者版本、完整输出、退出和清场。可信 reporter 应独立形成正式 case 结果，项目自己的 stdout 即使恰好符合 JSON 也保持原始操作数据。先落一条锁定的本机验证配方，复用 M15 已有的进程生命周期和最小环境模式。实际可写、非预期文件访问、无法确认隔离、外部依赖或未证平台应阻塞，检查失败和结果未知各自留原收据。
3. 新宿主 command source 使用独立可核类型和原收据，复用 `software-test-observation.ts` 现有 manifest/owner/runner/快照/精确用例及判决判断，保留现有 Codex 原生命令来源。将新生产适配接入 `BotEvidenceService`，将有效结构化结果登记为相应 `author-self-test` 或 `actual-test`。使用原请求键核重开、超时、终态未知、取消与实际排空，保护 A041 已冻结候选及报告历史。
4. 先补同一候选、实际角色、可执行固定用例、改保护域被拒、私有 scratch 成功、前后原 worktree SHA/状态、原命令完整输出/退出的生产 I/S。旧 SHA 结果、跨角色报告、缺完整报告和未获授权范围须保留拒绝。正式全链还依赖一个当前生产允许的实际软件作者/候选来源。`NativeDocumentWorkRuntime.taskContract` 同时拒绝 `implementation`、集成及真实软件验证，单补 QA runner 不会让现有 Claude host-only Work 自动能产出正式软件候选。

## 已核失败门

A041 上一轮实际旧证有同一个受控本机范围中的两种正式预检拒绝，而非新跑的安全实验。作者软件校验报「实际必要验证器未核」，独立 QA 报「实际软件测试或非当前规则不能由文档核对代替」。计划结构已验证，正式 WorkRun、子任务和 Attempt 均为 0。[原生产预检证据](../README.md) · [源码所在位置与证据哈希](source-evidence.json)
