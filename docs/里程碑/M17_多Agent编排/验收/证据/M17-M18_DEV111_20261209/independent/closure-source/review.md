# DEV111 · Codex 订阅实际身份、offering 到正式 Work 的独立源码合同评审

2026-12-09。仅只读 feature/0.1.8 当前源码及已归档 DEV110 概述、M17 R1.0/A2.0。生产修改由协调者负责；未启动 App/CLI/模型、读取用户 HOME/认证/真实数据库或访问真实服务，本报告不改正式账，不是 U/I/E/S 执行。证据源码 SHA 为读取后当前共享工作树观察，非包冻结声明。

## 1. 实际阻断点（按优先级）

| 接缝 | 发现、边界 |
|---|---|
| src/main/index.ts:246；core/ai/agent-tools.ts:84–92,182–198；agent-service.ts:36–68,149–185 | Scoped home 下 probeLoginStatus=false 是刻意禁查 host account，全返回 none；合法独立登录也无法建立可用产品 login Profile。不能直接翻开关；现通用探测 interactive login shell，不能保证真正是独立账号。 |
| launch-env.ts:100,109–128；core/agent/profile-launch.ts:73–85,147–153,190–224；wiring.ts:149,167,397–411 | App OS/safeStorage HOME 不改，CLI scoped 子环境只覆盖 HOME，继承 CODEX_HOME/USERPROFILE 等及 shell route，可能指非受准根。订阅检测自动调用普通目录预取，须同已确认 scope。 |
| core/ai/agent-service.ts:161–185；core/bots/native-qualification.ts:53–75 | login 有意存 models=[]/defaultModel=null；63 行 membership 对 provider/login 一起检查使合法实际订阅目标必败。不可把动态目录持久化为 login models，亦不可把 membership 移动后无证明地使所有 login ready。provider 仍核原 exact model/available/effort；login 通过独立可信当前观察。 |
| core/agent/subscription-catalog.ts:30–56,76–107,110–146,149–169；drivers/codex-app-server.ts:33–54；drivers/codex-catalog.ts:21–27,38–77 | UI cache restore 可 ready/verified，wait 可能在旧 cache 可用时返回，unavailable 可保留旧数据，modelsForRun 可返过期；preview 并发查 account/list 且忽略通知，宽容目录过滤重复、fallback 及 stderr 仅已知标志。这些是显示缓存，不是本次实际账号/offering 或资格。 |
| core/bots/native-profile-qualification.ts:50–54,57–64,88–120,128–145,163–178,184–189；native-document-work.ts:63–65 | 现真实 qualification 明确 provider Claude-only，probe、proof schema、system-preset-append、有效投影均精确 Claude；正式 Work 的 profile() 亦只收 claude-sdk。仅修登录与 directory 不会开放 Codex；不可改 verified、借 Claude proof、移除权限门。Codex 独立真实 qualification 仍欠自然自主自动压缩、当前 MD 真读取、实际动作前约束、冻结恢复；项目 ACL 另证。 |
| core/agent/profile-launch.ts:153,224；wiring.ts:156–164；managed-launch.ts:61–75,103–128；agent-run-service.ts:165–175 | login compatibility identity 来自空 p.env 而不含 actual account，assertCurrent 只核旧配置若干字段和路径字符串；当前源码配置/工具/账号变化不能完整反映，可能复用旧账号 native binding。必须将稳定真实主体绑原资格、Work、run、actual launch。同键不明确安全时不换键/新 binding。 |
| core/agent/profile-launch.ts:98–131,221；managed-launch.ts:70–75；native-profile-qualification.ts:136 | Codex governed 每个 private CWD 生成具体 ancestors projects trust flags 和 project Skill roots/disable；profileRuntimeFingerprint 虽去 cwd 变量，保留 cwd-specific extraArgs/roots，probe 与真实 Work private CWD 必然可能假漂移。不能全删真实参数；稳定主体+策略版本指纹与逐 CWD 经 host 生成/严格核实的有效参数、实际根、权限分开。 |
| core/bots/native-profile-qualification.ts:45–47,55–71,84–103 | 重启 running→unknown 正确；start 原请求 receipt优先，但 latest unknown 只查当前 profileDigest。增加账户/配置摘要后，新 digest 不能成为绕开原未结资格操作的方法；原 durable key、owner/drain 与未安全收尾独立核。 |

## 2. 最小实施顺序

### A. 独立明确 scoped actual metadata，不削弱原守卫

- 复用安装/version。仅为明确获准且能切实核 scope 的 Codex 增加独立直接 metadata path；绝不用登录 shell 查身份。绑定实际 resolved exe/版本、canonical private cwd/HOME/明确收束于授权根的 CODEX_HOME（适用 USERPROFILE 同 scope）、有效 auth storage 及当前配置。不能从 auth.json 存在/时间戳、配置正则、登录 UI 文字推断账号；无法核实际 scope 保持 unavailable。原其他 scoped tool 禁用 host account 查询、App OS/safeStorage、日常不动。不得复制凭据、借 Keychain 随意访问、写用户实际配置或回落其他账号。
- 生产应用实际 account/read(refreshToken:false) 仅返回所选实际订阅可观察稳定身份；hash 后处理，不输出 raw account/email/plan/token/request body。身份无法区分则不确认。CLI 版本探测的 shell PATH/proxy 与真正 app-server effective env 分开验证。普通自动 UI modelCatalog 也不能由新账号探测绕出原 scope。
- 在精确授权环境、同已 initialize 的真实 peer 上建立 host-only 当前观察：account/read → model/list → account/read，前后二者真实订阅身份一致，通知 revision 未变化、进程/协议正常、无 fallback/超时/未知/重复冲突/不合法或无确切分页。确认 exact model ID（不是猜 alias/display）及确切显式 supported reasoning effort。若 effort=null，仅在原生实际默认语义可核的情况下继续；否则不自动选值，保留用户目标。目录已公布仅是 offering 元数据，不保证可发请求，更不证明物理模型或实际执行效果；无 stderr 告警不足以证明供应商运行。
- UI cache 保持现普通语义，不消耗 SQLite ready/verified、fallback、modelsForRun 或 renderer 声明来建立 host proof。login models=[] 不改；observeBotProfile 仅当前配置/提供能力观察，真正 profileProof 另核真实资格。
- 持久稳定 subject 绑定当前 account 摘要、model/effort、profile/runtime/config+binary/版本；每次活观察另含本 host boot epoch、peer/revision、短期单调 freshness。随机 refresh id 不能进入稳定 binding 身份（造成同账号正常再核自动开新 native）；旧缓存/重启没有 freshness；退出/账号或工具/配置及任何有效通知变化立即失效。只有已明确原安全收尾、同稳定主体真实重核且原资格仍适用，才明确恢复原绑定，不自动重开 unknown。
- 异步真实观察在正式 prepare/accept 事务外；同步事务只能查当时内存 current lease/subject/原不可变 receipt，不等待外部。所有可信 proof 从 main 自身观测生成，不允许 renderer 传 proof/account/env 成为权限。

### B. 接入原 governed Work launch，不另做旁路

1. core/agent/wiring.ts:127–175,182–189：原 resolveNativeLaunch 取得实际 derived launch 后绑定稳定账号/配置。provider 原连接核证不动，login governed 的 compatibility 增 account subject；assertCurrent 要核工具 current path/version/installed/login、Profile available/loggedOut/当前选择与 revision、真实根及有效配置/routing/argv 与当前 lease。不能只看路径字符串。配置原文/凭据不入任何 receipt；auth 身份靠真实 native metadata 而不是读取认证文件。
2. managed-launch.ts:61–128；agent-run-service.ts:159–175,190–194,239–252：host canonical launch/effective configuration 及资格的 exact matching 包含上述主体、scope、权限版本。保留完整 actual argv/Skill/MCP/目录身份；Codex 逐 CWD 投影须可信生成和严格校验，不能删参数。实际 per-CWD gate 仍独立验证内容。
3. drivers/codex-app-server.ts:160–164 initialize、167–218 native open/resume 前：same peer 实际 recheck，原 Skill/MCP 等 async 核对后仍核有效 lease/owner/config；219–224 原 model/effort actual response 确认保留并要求 account-bound actual receipt。252–258 nativeSelection 目前有条件返回；agent-run-service.ts:269–273 仅在获得时比对。严格新路径明确 model/effort/account receipt 必有（null 档需有自己的原生语义），不能缺 receipt 也 ready。
4. codex-app-server.ts:446–471 当前仅处理 MCP rev，account 相关广播进入通用 raw event；在 generic emit 前转 host 安全失效信号，不保存原账号 payload。账户 logout/更新/即使同名账户重新登录、进程断开、scope/config 或 tool drift 都不授原 lease 后续效力。已在途请求不能假称未发送/撤销，保留原键、安全收尾，既有实时业务 effect Gate 不动。
5. agent-run-service.ts:768–789 的 beforeNative 是 durable Work gate（bots/admission-service.ts:293–307 持久预算和发行意图）；798 dispatchTurn / 808 startTurn；driver 368–415 实际 peer 前另有 MCP check。应在 durable gate 之前完成异步当次 exact account/offering 复验，最终实际 JSONL write 前再作无未经复核 async gap 的 owner/peer/revision/expiry/config/选择/原 context check；可把已有异步 MCP check 纳入同一 preissue 生命周期，但绝不能以账号 proof 替换。已写出/结果未知保持原键与预算意图，只有原真实安全未发/terminal/drain 方可按现行流程处理，不通过换新账号或 probe 重发。普通未受管 M14 行为不动。
6. native-profile-qualification.ts 建独立真实 Codex adapter+独立 evidence schema 和严格逐范围有效 projection；不把目录/driver flags 当 capability，不复用 Claude verified。native-document-work.ts:63–65,126–132,193–238,247–251,345–354 原 exact member/profile/proof + frozen Work grant 是通用复用点；待真实适用 driver proof 已建立后才允许同合同消费。当前只 narrow host-only，不等原项目文件/命令执行权限。精确 read-only sandbox 参数（Codex open 199–205 / turn 391–405）及已有 managed MCP 真实目录观测（225–230,368–389）各是前置，不证明完整实际 ACL、方法加载消费或自主压缩。

## 3. 反例/验收路径（先独立 U/I，后真正授权真实证据）

- 合法 scoped login 真实正对照；未知 scope、HOME/CODEX_HOME/USERPROFILE 冲突、有效 auth storage 不可核、工具失败或 scope 指非授权根皆拒，证明无 host/daily/keychain fallback。普通 scoped 其他探针禁用回归；不使用 login 假标签充正向。
- login models=[] 的 exact target/effort 有可信 current proof 才过配置层，native 仍独立 blocked；provider 缺/离线/未选/错误档位继续挡；改变 Profile 仍保留原显式目标/历史，不以 default 静默替换。
- cached ready、旧 fallback、隐藏/错目标、冲突、错误 effort/null 不可核、分页/超时/缺 identity，均无 strict proof；同 peer 前后账号与通知 revision 一致才确认。
- 相同目录不同账号、埋在 await 的变更/通知（即使同账号重新 login）、tool 同版本但不同部署/bytes、真实 config/root/route 漂移、host restart/旧 epoch，原 live receipt 一律失效；普通和无关任务不串、真正同 subject 新鲜再核不打开新 binding。
- prepare → accept → actual thread start/resume → native turn/start → before-effect 分别在窄边界测试安全身份 drift；未发不派、可能已发保留 unknown/原预算/回执，不因 transport/model 文字完成改写；原效果安全收尾前不得新 key/auto alternate。
- 同原 key restart 只读原状态、running→unknown、换 config/account digest 不能清 unknown；已终局未发且实际原 owner/drain 后可显式新合法请求。
- 实际批准两个 Codex 目标 exact native account/offering/model/effort/session 真实证据、独立自然自主同轮自动+原生手动压缩、实际当前 MD 读取/拒绝过期及受限动作、实际冻结原绑定重开、原同 Work usage；目录或受控替身不代全链资格。每层按原合同归档。

R03/R04：当前 Profile/目标/实际 native 非同义，真实硬预检与接受校验，同原 key 恢复无静默迁移。R33 原 actor/owner/在途预算。R35 原系统/开发者指令、自然自动与手动、当前读取和动作前 Gate 同真实配置。映射 A011、A076、A095；A072/A103 强制操作与路径；A089 自然自动/手动全链；A065 原 Work 实际用量。DEV110 已归档独立合法登录目录双真实目标与手动压缩 I 子步，不是正式 Work、自然自动、ACL、资格或整例通过。

## 4. 独立安全归档白名单（仅 3 个本目录文件）

review.md —— 源码行号、结论及拟验证；source-manifest.txt —— 相对源码路径与读取后 SHA/分支 HEAD，不含 diff/env；archive-sha256.txt —— 前二文件哈希。禁止拷 DB/HOME/auth/config 原件、真实用户目录、账号明文、日志、环境变量、request/response body 或凭据。所有实际 U/I/E/S 执行数为 0，本评审独立，不是正式验收。

