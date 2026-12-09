# DEV109 · 集中的真实安全存储前置、本人弹窗核实（2026-12-09）

沿用 M17 优先的现行 R1.0/T2.0/A2.0、M18 B0.12 原范围、真实分层/独立数据；同 [DEV108 现行实包](../M17-M18_DEV108_20261209/README.md)，源码清单 SHA-256 4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d、asar e5a866a38c4ecde634253a9e44f4f79551b511a378dd5715c545e91490277140、实际程序 7ce90ea66bf89d7dc179cb59ffd205c85a35abcbd045926bc5e5537b5384cb09。未改生产源、需求、原型或原用例合同。

## 无实际密钥的页面前置（真实包局部 E）

- [首轮原结果](readiness-v1-red/actual/result.json) 与 [原截图](readiness-v1-red/actual/failure.png) 实际进入设置→智能体→供应商→本机合成占位配置。原 driver 误找“填写”按钮；真实页面已显示密码输入控件。PID 82174 正常退出 0、0 secret/Run/Task/模型调用。
- [独立实际 UI 初值核验](readiness-v2/selector-root-cause.json) 明确现有源码对缺 Key 初始即进入编辑态；未修改产品、未跳过原真实输入动作。新独立根 [实际结果](readiness-v2/actual/result.json) 4/4：真实无密码警告、空字段且保存禁用，真实 CDP 输入公开惰性 42 字符占位后保存可用；不点保存、关闭草稿→原 provider 无 Key。[真实空框](readiness-v2/actual/01-actual-missing-key.png) · [实际就绪未保存](readiness-v2/actual/02-actual-ready-not-saved.png)。PID 84453 正常退出 0，0 secret、正式 Work/Run/Task、actual native、模型请求。
- 上述只是当前实包的真页面准备/安全前置，不计 B006 等完整业务通过，更不冒真实系统授权。

## 用户明确参与后的真实系统原件

用户确认现在可操作系统弹窗，故新鲜独立 App PID 86967、真实准确路径/包/renderer HOME/userData；沿用 DEV107 B010/B003 同授权精确需求及六批准字段，九个冻结实际相关生产源码 byte-identical（[源核](manual-keychain/review-source-pins.json)）。真实本地业务前置为 2 个项目、P1 三角色/关系、1 已取消草稿、2 合成记忆；只保存本地随机测试 relay credential，实际上游 Key 不交给 App，尚未释放任何联网阶段。真实系统保存一次发出 [原请求](manual-keychain/manual-keychain-dispatched.json)。

用户提供真实截图：[系统“找不到钥匙串”原件](manual-keychain/user-provided-system-alert.png)，中文为“找不到用于储存‘SmartDD Key’的钥匙串”，按钮只有“取消 / 还原为默认”。非普通允许访问提示，明确告知用户**只取消、绝不还原默认**。已返回原产品错误“系统安全存储不可用（safeStorage），拒绝以明文保存密钥”，原安全失败完整保存：[实际结果](manual-keychain/actual/result.json)。本轮自动化未执行还原默认、未尝试改动日常安全存储或放宽环境。具体用户是否已点击取消未假定；实际 App 正常退出 0、原请求明确失败。原本地 relay 0 上游调用、0 reject、实际关闭，[原通信摘要](manual-keychain/relay-receipt.json)，没有 B010/B003 新生成/复制或业务 Work 的实际 E。

[三个新根独立物理闭库](closed-independent-audit.json) 核实际三个 PID 及 relay 退出、原数据库无 holder、无 WAL/SHM、只读 before/after SHA/inode/size 不变、quick_check=ok、外键 0。真实本人前置的新根：仅 2 项目/1 Team/3 成员/1 cancelled Work/2 合成记忆，无 Provider/Profile/secret/WorkRun/Attempt/Task/Native 资格、budget；全部正常基础设施收尾。独立只读观察器首次因 Python connection 的事务 context 不等于 close 误报自身 holder，原红说明保留；显式 close 后独立真实通过。[源码复核边界](source-review/secure-storage-boundary.md)。

结论：系统原因已从“可能等待授权”收窄为实际缺可用钥匙串，产品安全拒绝路径真实可核。绝不通过系统默认重置、日常凭据或不受证的替代 backend 强行通过；正式供应商资格与真实业务仍缺。新真实整例通过 **+0**（本专项）；旧失败/未知根不重开。未安装日常 App、提交或推送。[唯一联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)。

## B023 · 原负向预检/漂移/原请求三独立真实场景，整例通过

同 DEV108 冻结包，独立真实生产 OfficialBotDistribution/PlanService/LaunchService 前置 I 1/1，仅三独立合成项目和终态准备 carrier，不造 accepted 或 Native 资格。[前置及准确源](b023-actual/evidence/driver-plan.json) · [前置 I](b023-actual/evidence/fixture-vitest.json)。

[真实 App 结果](b023-actual/actual/result.json) 三场景 3/3：

1. **必要方法真实缺失与恢复：** 独立实际官方方法包原 CHECKS.md 只在该私有夹具中移走，真实用户 UI 启动预检；明确 required-methods 缺项、无 Run。恢复同 inode/原 SHA，先核原拒收据再通过 UI 发起唯一绑定的后继预检，原方法缺失诊断消失，原历史保留；因其它真实资格不足，新请求仍正确阻塞。
2. **实际配置漂移：** 真实页面修改特定团队成员 SOP，实际产生新成员修订与配置 digest；对原 prepared 点击真实启动，原请求 configuration-drift 拒绝、0 Run，历史及原核对保留。
3. **原接受结果未获终态：** 当前私有 SQLite 精确 9 秒 BEGIN IMMEDIATE 写锁、0 mutation，真 UI 点击确认启动而非撤回。真实页面仅保留原键和“查询原收据”、不生成新键；释放锁后通过 UI 只查原键，实际原仍 prepared、同键再次查询原值一致，0 Run；原终态核实后才显式撤回清场。此原真 E 是未接受前的实际故障，不是 postcommit 丢响应。旧 DEV08 受控 I 已实际持久化原受理再丢响应，同键唯一 Run；两层互补且不虚报现网故障。

[独立完整跨层裁决](b023-actual/evidence/independent-B023-adjudication.md) 按原 B023 C2/C4/C5 与 U/I/E，使用当前 DEV108 相关 U/I、DEV33a/DEV37 原真实正向受理依据及七个精确相同服务源，裁定 **M18-B023 正式整例通过**，只限原负向启动预检、漂移和未知原收据合同；不外推 M17-A011 或当前真实 Native 资格。真实 App PID97034 正常退出0，renderer 错0，方法原件恢复；[独立物理封存](b023-actual/evidence/poststop-readonly-audit.json) 0 正式 WorkRun/Attempt/实际native/provider/secret，新历史无重复。截图为实际视口，完整控件文本与主进程原收据见 result JSON。原缺项和受控/真实层不混淆。

## M17-A065 · 用户本人真实独立 Codex 订阅登录及实际原始用量

经用户明确允许，启动全新独立 HOME/CODEX_HOME 的官方设备登录，仅用户在官方页面处理。本人回复“codex已登录”；[官方 CLI 0.173.0](codex-independent-login/version.txt) 的 [登录前状态](codex-independent-login/pre-status.txt) Not logged in（1），[设备退出码](codex-independent-login/device-exit.txt) 0，[登录后状态](codex-independent-login/post-status.txt) Logged in using ChatGPT（0）。不读取、复制、归档凭据、登录设备码或用户原会话。

同源 DEV108 现行 CodexAppServerInstance 及实际官方 CLI，用独立空 work root、read-only（原生命令网络禁用）、无工具、无项目数据，发两条独立短合成文本；[原驱动计划](codex-independent-login/probe/plan.json)、[实际结果](codex-independent-login/probe/result.json)。实际确认 GPT-6.2-sol/high，当前实际原目录 8 个模型、准确 target 有 high、未 fallback；同原生 thread 两不同准确 turn/clientInputId，真实 start、原模型文字标记、原 usage 通知、真实 terminal 全一一对应，2/2 正常成功、0 tool/diagnostic。第一累计 12,304 tokens；第二累计 24,651、last 12,347，差值 12,347，与现行生产 codexUsageIncrement 一致；币种、费用/实际扣费未证，不冒账单。隔离 CLI 前后实际登录保持；[独立后验](codex-independent-login/probe/independent-closed-audit.json) PID8024正常退出0且不残留、私有 CLI 状态无 holder、工作目录仍为空。首次私有 bundler 误用无路径映射的 umbrella tsconfig 失败、按生产 Node tsconfig 复验绿并保存原证，不曾在初次失败时启动原生 CLI。

因此 A065 原“真实非空 Codex 计量”前置已有证，仍欠**同一正式 Work/Attempt/预算操作的实际回执接线和真实产品页面**；原受控账本去重、估算/unknown、冲突及现有实际UI不重算整例。A076/A089 可复用独立真实订阅与当前模型档位，但未进行真实压缩/原生合格权限/官方多岗执行。

现行独立实包在 SMARTDD_CLI_HOME 存在时明确关闭 AgentToolService 的 login status 探测；普通订阅 Profile 的模型目录又不能用静态空 models 或手输字符串冒实际 offering。后继先按原安全角色/作用域设计真实独立登录 Profile 的产品接线与 Bot 复用现有 M14 模型目录选择，绝不移除隔离保护、复制密码、伪造 Native 资格或绕过钥匙串。继续 M17 优先，B006/B007 等共用前置后再批量验收。

本轮联合完整正式账新增唯一通过 **M18-B023 +1**；具体统计以唯一联合账为准。未改生产/需求/原型，不安装日常 App，不提交、推送或发布。
