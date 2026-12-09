# DEV116 — 真实系统安全存储恢复、真实 App 原生验证及合成合同澄清（2026-12-09）

基于已确认 M17 优先的业务分组与原 R1.0/T2.0/A2.0 187 条合同，未改用户需求/原型/用例。用户已经明确授权独立真实供应商调用与真实系统安全存储本人前置；只在独立合成目录处理自造资料，不枚举、导出或替换日常密钥，不重置 macOS 默认钥匙串，不使用日常 App/业务资料，不扩大任何原生项目权限。本批先用 DEV113 的精确 `[387 输入、现行 App asar edabe366…]` 真实 App 执行；随后依据实际原生失败修正产品的**合成资格**合同描述，生成新的 DEV116 测试包，分开记实际证据。

## 1. 解决此前 DEV109 真系统存储前置

此前实际图为“找不到用于储存 SmartDD Key 的钥匙串”，并非简单允许访问提示；原隔离 `HOME` 场景真实失败不改写。本轮复用项目已经通过的 [M16 正常 OS HOME/独立 CLI 规则](../../../../../真实App自动验收流程.md)，核当前产品 19 个实际源码文件及9项边界：[实包源码/隔离审查](app-storage/source-audit.json)。只有应用主进程保留正常 OS HOME，以便原生 `safeStorage`；实际 `SMARTDD_USER_DATA/sessionData`、CLI HOME、Codex/Claude、XDG、rc、Skill 发现及清理、浏览器 cookie 来源和工作区、语音配置均分离。`SMARTDD_CLI_HOME` 仍使普通日常 login 探测关闭，确认不靠去掉保护读取日常认证。未改变真实系统设置，没有 mock 安全存储。

[真实原 App 两次执行及存储回执](app-storage/actual/result.json)，[独立终态审计](app-storage/closed-storage-audit.json)：

1. 当前真实独立实包 PID21795，`safeStorage.isEncryptionAvailable=true`，**真实未修改的系统加密/解密**仅非秘密合成字符串往返成功（51字节密文，原字节不导出）。
2. 仍在真实设置界面通过实际 CDP 输入并点击保存，仅保存随机本机合成 token；实际 `hasKey=true`、独立库1个 provider/1条真实 secret，**没有外部请求**。[保存后的真实页面](app-storage/actual/actual-synthetic-token-stored.png) 显示的尾号仅为关闭的本机随机合成值，不是真实供应商 Key；原 DB/密文均未归档。
3. 原 App 正常0退出后，以同一独立数据冷启动另一个真实 App PID22148，真实系统存储原值从实际产品 `ProviderService` 解密、仅一次精确本机 `wy_ping` 成功；本机接收器核对实际原值，0额外拒绝或外部调用，第二次 App 正常0。独立只读终态：原库 quick_check=ok／外键0、无 WAL/SHM/DB holder/原回环 listener，原摘要不变；无普通项目/Work/Task/Run/原生资格。

该真实 S/E 前置已可用；它不等于真实供应商账单、全部订阅身份或任何正式业务用例完成。旧系统缺失时保持安全拒绝，日常 App 原样不动；同一 DEV113 实包上的这项实际操作已证，不重做或要求本人重置默认；**新重签 DEV116 包** 的实际原生存储在本轮下游又有真实系统等待（见 §5），不能把旧包真实通过继承成新包的当前系统授权。

## 2. 真正 App 原生资格，额外测试载体的精确核证

- [独立资格载体与原公开协议红绿](qualification-carrier/README-A.md)：保留 DEV115 最后实际 `fallback-credit-2026-06-01` 新协议头的原预外发拒绝，只允许该已观察同原已准私有会话、相同协议基础及已完成原三工具历史情况下的精确 continuation，再独立核**实际完整 payload**/模型/档位/角色/3宿主工具/同 physical device/root。17个 header 与15个上下文/5个 base shape 离线判断、原29个 policy 检查绿；不自添 header、不推断其费用/语义、不 wildcard。实际新 App 本次未观察到该特定新头，不能把离线重放当真实成功通过该变体。
- 首次新私有 host fixture 副本漏了原 unchanged `tsconfig.web.json`，Vitest 未启动测试、0请求；[保留实际红](qualification-carrier/runs/preflight-qualification/vitest-safe-summary.json)。补原 SHA 后 6 项 guard 和真实本机 SDK 三页预检；前2页仅本机 READY、第三实际审阅页观察后本机400终态，0真供方/0资格/0Work。[已准当前实际 SDK 契约](qualification-carrier/approved-probe-contract.json)。
- [实际 App 物理 scope 适配器](qualification-carrier/actual-app-scope.mjs)：独立只读，采用实际 native helper PID/出生身份/程序 SHA、仅此 PID 与此 DB 的实际 fd/设备/inode、业务 host epoch、原 target/配置/资格请求真实 running 行、私有实际生成的 Probe、stateRoot 与空原生记忆根；不读 `app_secrets`/auth，不注入任何 proof。原 helper basename 限制的红与实际精确 `lsof` 补证保留，25 次离线约束及本机只读测试，不屏蔽真实权限。
- [真 E 本机前置](app-qualification/runs/preflight-app-qualification/result.json)：同实际 DEV113 独立 App 真实系统存储，真实用户设置保存、实际 Profile 和单合成 Team 作为产品前置；真实导航模型/Skills 面板、资格授权提示与一次实际点击。原独立 root 真实 SDK 前2页本机 READY、第三本机拒止；[原实际 App 与 host 三页契约等价](app-qualification/app-preflight-equivalence.json)，5 个实际原生 envelope 逐项 system/tools/base/header 同一契约，角色随机摘要各自真实而不强作跨根相等。原 `failed`（故意本机止），无 proof、无 Work；真实 [闭库](app-qualification/runs/preflight-app-qualification/closed-app-audit-safe.json)。此层仅驱动/实际 UI 前置，而非模拟可取得真正资格。

## 3. M17 实际模型与宿主原红（DEV113 实包）

[真实 App UI/原独立配置/一次实际资格回执](app-qualification/runs/live-app-qualification/result.json)：PID31609，真实未修改 OS 加密、真实用户保存随机本机 relay token，独立真实 Opus/high 产品检查一次真实200，合成 Team 无项目文件、方法、记忆。真实资格面板由实际 UI 明示授权只发行一次。实际真实供方仅收到合成库存及当前实际专用角色/3种 host tools；实际供方 Key 仅在独立窄 relay 中引用，不进入 App/SDK/证据/命令行。原包真实启动/退出和物理回执详 [独立闭库](app-qualification/runs/live-app-qualification/closed-app-audit-safe.json)。

本次12条实际供方请求已发行，11条完整已知（9×200含连通、2×400）。原实际第一、第二页完成；第三页两次真实当前合同和精确单字节输入（expected=5，observed=3）和模型 `delta=+2`；宿主实际两次拒绝而非接受错误结果。[实际工具 ID/输入摘要与原真实 native 回执核对投影](app-qualification/runs/live-app-qualification/wrong-sign-projection.json)。原 `delta` 实际 SDK 工具描述及当前合成合同未明示差值方向（原实际两方数据源已核）；不能证明模型错误的唯一原因，但这是真实合同可读性的不足，不能要求模型猜约定。最后一个实际外部响应因原额外守卫不满足工具范围/参数形态而未交给 SDK；其具体原字段未保留，不猜测；outer `unknown` 保全，原产品资格 `failed`、无 proof、不换键或重放此根。实际 App 原 PID 正常退出0；独立外键/Db/监听全清、0 Work/Task/业务 Run、空合成项目不变。

## 4. 产品最小修正、回归及新 DEV116 候选

只把原**合成资格**的 `delta = observed - expected`（保留正负）和 `match`/`mismatch` 的唯一判据同时写入实际当前合成合同与3种原 MCP 专用工具中原 `submit` 的字段描述。当前观测数字仍只在 required input，未向角色直接提供正确答案；原 ref、角色码、重复提交、当前读取、精确数值、真实自然/手动压缩、恢复、实际权限及原收据断言保持。不调整模型、自然压缩阈值、原业务门、允许工具集合或系统权限。单一 `native-probe-contract.ts` 提供描述和业务原本计算，MCP 工具与当前 Markdown 使用同描述。

- [原失败单测](unit/native-probe-contract-red.json)：实际原 MCP `tools/list` 没有 `delta.description`，1红；[实际同描述及符号负/零/正绿](unit/native-probe-contract-green-local.json)，4个实际相关文件27全绿。第一次同组有3项本机 `listen EPERM`（[沙箱失败](unit/native-probe-contract-green.json)），不是产品红；原本机回环范围运行复验全绿。现行 TypeScript 两层 0。
- [新冻源](source/DEV116-source-manifest.json) `c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa`，389输入，4个精确归属文件；原 DEV113 源和构建树其它项一致。[实际包](build/packaged-hashes.json) `c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186`，compiled host `f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1`，6项原生 smoke 全绿。新旧实际24个 main/preload 比对只有主进程 index.js 变化，733个 renderer 文件逐字节一致；实际新包原判据与新合同文字已核。首次内部校验器将两个实际手动压缩文案误合（[保留](build/verify-package-first-red.json)），改校验器到实际原字面，包未重建或变更。
- [全相关回归](regression/summary.json)：原38文件+新合同1个，1002/1005 通过、0失败、此前同3个条件跳过不伪造系统层；无整例数字改变。新 compiled host 仍须重新取得真实原生资格，不能继承 DEV113 原失败、旧实验或任何其它主机证据。

## 5. 下游业务与正式状态

[真实单人文档 Work 继续前置（离线）](work-carrier/HANDOFF.md)：当前实际生产描述器（25工具静态定义，不等于运行许可）、实际 frozen context/actor/Work 原回执的只读路径、35项协议检查、真实56迁移 DDL 仅内存/170表/41 SELECT 与类型检查，独立准备完成，**未真实启动 Work，非 live-ready**。下一步用新包实际 SDK 本机核合同、真实 App 原生资格，再同独立合格 Profile 正式 Work/真 E；B003/B010 使用前述已证明的正常 OS HOME/独立 CLI 方案准备了下一批实际 App 验收，旧包真实可存储但新包系统等待仍按下文保留。用户确需本人步骤继续最后集中处理。

### 下游 B003/B010 在新 DEV116 真包的独立本机前置

[分组准备及精确 14 个受影响/依赖源码同一性、49项纯离线检查](draft-batch-prep/README-A.md)。保留仅原用户已授权的六个官方目录摘要字段（名称、职责摘要、角色标签、模板/修订 ID）、三段自造草稿描述，明确不传官方角色或方法正文；本轮尚未发任何实际 AI 草稿。实际模型/档位选择按现行目录真实控件准备。新的 renderer 键盘选择仅在实际真实 Web 控件可以不出现 OS popup、可信 change 与条件面板都实证时才能启用，不能代系统层；真实前台手交路径仍保留。

- [第一次实际新包本机前置](draft-batch-prep/actual/first-label-red/result.json)：真实独立 App PID67820，实际业务准备后调用安全存储前被外围 main inspection label 格式拒；原 0 外部、0实际 AI 草稿/选择、正常0闭库。原标签 `safeStorage` 的大写不符合实际固定 regex；[保留原红及实际四个标签重放](draft-batch-prep/archive/main-labels-replay.json)，仅修正标签，不改产品或绕过系统。
- [第二次实际新包本机前置](draft-batch-prep/actual/second-system-wait/result.json)：新独立 PID70267，主进程真实安全存储调用超时；[原精确 PID 符号安全投影](draft-batch-prep/actual/second-system-wait/owned-storage-wait-projection.json) 观察到 `SecItemCopyMatching`、`SecKeychainItemCopyContent` 等实际 Keychain 调用，不能由此猜系统弹窗内容、确切授权状态或新签名必然为因。真实正常退出未取得，原驱动 fallback 后 [独立物理闭库审计](draft-batch-prep/actual/second-system-wait/closed-abnormal-safe-audit.json) 核原 PID 已停止消失、无 DB holder/原 listener，原 DB/WAL/SHM 如有保持原字节，在独立副本正常只读观察 quick_check=ok、外键0，0 provider/secret/AI/WorkRun/Task。0实际外部；两次均无 nativeSelect 步骤，不能认定实际键盘选择可用、不能写完整 B003/B010。后续需要真实新包系统存储正常可用（如确实出现正常系统授权，只由本人处理；不还原默认），其他不依赖用户的实际生产 I 验证继续优先 M17。

现行唯一[正式联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)按原187条更新，本轮暂无新增整例；整体62/187，M17 40/108，M18 22/79。无需求、原型、用例合同改动、无日常 App 安装、不提交/推送/合并/发布。安全证据按原白名单；历史报告中 `.log` 原字节以 `.log.txt` 入库及映射；原 TypeScript CLI 文本仅去掉末尾额外空行，原 SHA/字节可由 [映射](archive-path-map.json) 复核；不归档 raw 请求/响应/provider Key/合成 token 全值、用户或测试 DB、HOME、原生日志。
