# DEV109 独立账户选择契约 · 防御性只读设计复核

结论：**可以作为明确受权、默认拒绝的窄配置目录功能设计；不能作为目前隔离登录布尔开关的局部改变，不能由此宣称完整实际 Native 执行。** B006 先实现真实目录读取与配置保存，独立 account authority 只允许 Codex status＋catalog；仅在另有真实执行授权且全链核准后接普通 M14。受管 M17 原 Native 资格/ACL 一律不变。

依据：DEV108-source manifest 4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d。仅源码/公开归档，只读，不访问任何实际账户目录、密文、凭据或CLI日志，不调用程序/模型。

## 1. 实际链路复核（当前还不闭合）

| 生产入口 | 现有事实 | 新隔离权威必须保持的边界 |
|---|---|---|
| app/identity.ts: configureAppIdentity；index.ts:144,153–159,194–246 | userData override 不等于物理身份；baseEnv 从全 process.env 过滤少量控制变量；scopedHome 提供 CLI、Skills、browser 等共享根；OS/safeStorage identity 不变。 | 启动前冻结主进程自己的授权目录集合；目标不是系统 HOME，不把 authorized account 的环境放进通用 baseEnv；无 selection、不合法 selection、取消均不调用账户。 |
| index.ts:246 AgentToolService；agent-tools.ts:69–82,101–119,132–145,170–198 | 原 scoped guard 明确安装检测-only。普通版本发现及 login status 都走交互登录 shell；customToolPath 与 refresh 共用 inspect。 | 保持原 guard，新增独立受限的 Codex-only status authority；官方已核 executable/version 直接执行官方受限状态查询，不能继承普通 shell、自定义 executable/flags、任意 profile env 或授权给其它 CLI。正常日常入口不改。 |
| ai/runner-detect.ts:89–111；agent/discovery.ts:138–185 | 现 probeDriver 依赖 shell PATH 发现、可带 shell proxy；protocol probe 在独立空根、不是账户验证。 | 精确 scope 内的目录/真实运行必须使用同一受验官方直接检测 descriptor（不能把受控假检测当真实能力）；原协议探测保持隔离和原准入，不从任意 PATH/临时工具拾取另一身份。 |
| agent-service.ts:44–72,134–144,178,197–199 | login 持久化、Profile available 依持久 installed/loggedOut；实际 startup refresh 异步；login 扫描/新配置可能触发自动订阅目录。 | 旧DB中subscription只是一条历史事实，不是本次授权。新作用域的Profile必须本进程当前 authority 逆核；取消/失效不能被迟到结果恢复。重开不得自动退回日常登录，原业务不迁移、不覆盖旧凭据/历史。 |
| wiring.ts:398–431,490；subscription-catalog.ts:39–56,76–147；codex-app-server.ts:34–64；codex-catalog.ts:21–78 | 正常 scope/cwd 有检查、只读 account/model 目录，不发 Turn，但后继 probeDriver/withShellProxy 仍会重新用普通环境。缓存身份的 stateRoot/Auth 文件metadata/配置stamp不是强制 file-store；当前 preview 可在 account/read 未获明确身份时仍返回 model/list confirmed，cache 可以显示已验证历史或 refreshing/unavailable 旧项。 | 只针对明确隔离契约要求 live scope 与同原账户的已知、无秘密身份确认。查询与发布/恢复缓存前都重核 scope，失效不可显示成新ready；原实际 model offering/effort 仅是目录证据。不能凭 file stamp、cache 或 CLI login 字符串冒当前账户正向。 |
| profile-launch.ts:67–81,147–154,190–225；agent-launch-plan.ts:63–87；wiring.ts:127–175,182–189 | login 保留 native CODEX_HOME；普通路径使用宽 baseEnv、可含用户扩展、配置及既有原始参数；resolveLaunch 现 assertCurrent 比较canonical cwd/stateRoot 和部分 profile 字段，并非 scope 或 account；底层 spawn 使用传入最终 env 和 args。 | 授权配置与授权实际执行分开。若未来支持实际运行，compose 原 assertCurrent 加当前scope/工具/配置/账号/lifecycle，严格绑定最终 env、授权 cwd 与既有审批范围，所有运行入口发出前核准；不改变原生 sandbox/审批/Skill/项目权限。 |
| agent-task-service.ts:562,851–887,1247,1391；agent-run-service.ts:190,240–255,855–884 等 | 现有真实 start/resume/dispatch 及部分active控制有 current checks；普通 steer/command/goal、通知/恢复另有语义，不能只靠第一次 launch。 | 配置-only 不调用任何发行动作；未来真实运行逐类核发行动作和持续原权威。失效停止新动作、合法取消/排空保留，原未知不新发、不中断无关实例。 |
| wiring.ts:492,495–501；manual-terminal.ts:24–33；schedules/service.ts:30...；rpc.ts:160,169–186；pty-manager.ts:28；managed-mcp-source-environment.ts | 终端/旧配置/调度/应用/能力投影共用 baseEnv 或自身解析；旧入口与现代M14不只有一个 resolver；Skills/browser使用scopedHome。 | 绝不把授权账号全局暴露给这些消费路径。配置-only 明确不具普通/Legacy任务、定时、终端/MCP、受管执行授权；普通 App 的非 scoped 行为不变。 |
| bots/native-profile-qualification.ts:49–53 | 现受管资格仅 API Claude 已核宿主专用，真实 Codex subscription 不是资格。 | 不改，仍独立建立真M17 adapter/ACL/角色/方法资格。 |

## 2. 可接受的最小分层契约

**先做配置-only，不做全功能登录测试开关。** B006 所需真实本机Profile/模型目录/档位、Skills配置（不执行模型），不需要通过普通或受管任务。新增 authority 是主进程显式运行选择的、只对本轮私有测试资源有效的能力对象；不是 renderer IPC 传入布尔值、路径或日常 Profile 标志，也不是原 scoped guard 的反向条件。该对象只授权官方 Codex 的状态/目录行为；产品 UI 可正常创建此已实证登录来源的配置，执行状态独立为不可用或尚未授权。M14 普通任务另批才考虑扩展。

安全准入最低条件：
- 独立记录明确用户许可、固定测试用途/生命周期和本轮私有资源身份。主进程入口统一校验实际 app userData 与 scope 的一致性。地址字符串、名称前缀、单一环境存在都不足；无选项保留原逻辑，选项无效拒绝并保留原数据，**绝不自动改用日常**。
- macOS 使用 canonical 实际私有临时目录、当前UID、独立权限及明确的 home/state/userData/临时配置子目录身份。必要路径的owner/mode/真实物理身份、逐级范围和非符号链接由生产专门验证；不能把一般文件路径检查作为完整隔离证明。只核必要文件metadata，不读取或哈希账号认证内容；本轮已有登录根由官方CLI使用，不复制、不导出。新 App 不借用旧业务数据库、旧未决状态或旧权限，也不能无意将旧授权 HOME 当全 App Skill/browser 可写根。
- 官方本机二进制及版本必须事先独立确认，只有准确实际身份可执行；明确 file-backed storage 合同在状态与所有目录/未来实际进程中一致，不回退系统钥匙串或其他身份。读取现行 WillYou 源只证明它能判断缓存本地文件位置，**不证明** 官方 CLI 已真正支持/使用特定 file-store 或不会经其它配置路径，因此需正常真实独立官方合同验证后才开通；不去摸真实凭据。
- 通用环境维持非账户的隔离，专用 Codex 子进程由固定最小非秘密环境与固定已授权状态根构造，不继承社交 shell、任意配置、插件、用户代理、凭据变量/登录环境。实际配置可能包含额外外部路径/程序的情况不能仅凭“config.toml不是symlink”判安全；只允许已确证的本轮最小配置和受验来源，不接受未知配置或外部路径。避免写旧配置或改变默认 permission。
- 稳定 scope 对象应绑定 root/目录/工具身份和 host ownership，通过原生产生命期门。所有异步请求在发行前及确认结果前重核，账号/目录/工具/配置/窗口/host 失效时丢弃迟到结果、保留原事实。旧缓存/旧DB状态不授新权限。重开必须重新确证同授权 scope；使用清晰 scope 身份避免搬移后继续日常账户。
- 0700＋同UID/canonical＋非symlink 只能保证本轮正常受控资源识别，**不能作为防同UID其它进程、任意代码或文件竞争的强OS隔离**。若要求不可信本机代码下的完整保密/访问限制，另需真实隔离身份和系统控制；不能由本契约或“只输出合成文字”的提示代替。配置-only 避免进入这些更大执行边界。

## 3. 最小实现验证／回滚判据（建议，未执行）

A. 本地U/I（新合成普通目录、无真实凭据/外部账号）设正当配置与普通配置错误、失效生命周期：原无 selection 的 scoped guard仍不请求 login；仅明确匹配的 Codex-only 正常 scope 有状态查询资格，其他工具/旧任务路径保持无账户环境与拒绝；输入/版本/状态不可靠即失败且不记订阅；实际 scope 关闭后的迟到read不能产生 Profile 可用、缓存新ready或发送。测试替身只证明程序契约，不能充当真实SDK/登录/资格。

B. 受控目录U：仅复用真实 existing catalog RPC/类型，配置-only 卡片明确目录/模型和档位实际可选与执行未授权，不自动 fallback；同 scope 的实际 account identity 不可核时不返回新ready，也不暴露原账号信息。原 M14 常规catalog和 agent settings 不改原则。manifest/default、旧数据重开、已确认 seed/版本保持不变。

C. 以后经用户已有授权的真正配置E：新独立 data、确知官方 CLI + 同 scope 正常状态，实际UI创建一个合法本机Profile，读取真实目录并选择明确 offering/effort，保存/reopen；逐阶段核真实同 scope、0模型Turn/Task/Work/Native qualification/权限、更无其它工具账号调用。只保留非秘密身份、状态计数、必要UI与当前版本证据。若官方 file-store/当前账户/物理scope没有确证、操作拒绝/失效，停止不替代授权、不重复未知。

D. **实际 M14 launch 是下一独立Contract**。若另获授权，必须覆盖本表所有真实消费面，真实当前账号身份在native初始化前后可核，原单次合法行为及所有发行动作持续绑定；正常取消/物理资源释放独立，历史只读，不重复旧请求。M17 不因此得到受管许可。若尚不可提供防止外部路径和通用运行的实际边界，选择配置-only/原已有真实独立CLI证据，留运行缺项，而不是放宽原隔离。

回滚仅回到原安装检测-only模式、使新 scope authority / 目录 / Profile 执行不可用；原Profile信息、旧密文、已有实体与历史保留，不触认证内容/系统授权、不清除文件、不因拒绝改用其它模型或认证。正常退出按原句柄等待并审计；失效未决保留。

**结论：** 最小配置方案可进行防御性设计和本地红绿；不能仅靠当前提议的 root检查+direct login status证明含“所有普通Native实际launch”的安全闭包。把真实订阅目录UI先修、配置授权与执行授权显式分层，省去重复空账号App，同时保留全部现有权限与M17资格门。
