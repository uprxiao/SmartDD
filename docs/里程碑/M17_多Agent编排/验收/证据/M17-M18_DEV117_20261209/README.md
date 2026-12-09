# M17/M18 DEV117：当前原生契约独立实测、真实供应商连接未知及公开本机 App 路径

- 日期 2026-12-09（Asia/Singapore），feature/0.1.8，基底 `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`。本轮没有改产品需求、原型、生产源码及构建；沿用 [DEV116](../M17-M18_DEV116_20261209/README.md) 389 个正式来源、合成验算定义与包。可恢复源清单 SHA-256 `c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa`；包 `app.asar` SHA-256 `c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186`；实际 host 合同 `f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1`、Claude 2.1.334 固定执行文件。授权测试限定私有隔离合成环境，无系统授权绕过或发布。原生窗口工具意外启动额外无隔离参数进程的事实、非本轮数据库句柄及清理另见 §7；不据此保证日常库未变化。
- [现行冻结源核对](prepared-carriers/source-continuity.json)、[实际离线 stdio 三描述符](prepared-carriers/qualification-carrier/expected-current-descriptors.json)：旧三工具的请求形状、权限、字段与合成数据不变，仅 DEV116 已批准的 `delta` 与 `verdict` 两个描述改变。实际生产服务生成的新规范化描述符摘要 `c6c86dd386c1e0f21a9c03c4e6445152fb6839228164cf3f3a1eab67f8dded34`，不预填当前答案。 [本机守卫 33 项](prepared-carriers/qualification-carrier/current-contract-pins-test.json)、[原政策 29 项](prepared-carriers/qualification-carrier/policy-test.json) 负控独立通过，只证明测试载体防误发，不是业务资格。

## 1. 先完成 M17 共同实际 Host I 前置

用当前实际 `NativeProfileQualificationService`、实际 M14/SQLite/工具和固定 CLI，在独占随机本机端口做原流程预检（纯合成回执，0 外部调用）。从真实原始请求中观测到 6 条：1 条成功的公开合成连接检查，2 条本机历史 `READY`，然后第三真实审核步骤的本机停止及同原停止后的两次本机拒绝。现行新的三工具摘要、实际原生静态通道/角色、公共协议及先前基础形状严格吻合；真实原资格状态 `failed`、没有 proof，零 Work/Run/Task，不能计为资格或正式业务通过。独立核原正常结束、自有 PID 与监听释放、物理 DB 快照及 `quick_check/foreign_key_check` 后，唯一生成当前同传输的实际本机前置合同（SHA-256 `ea3e1db579ff6fffe8d178ad9089424547b83ba0faa15b4a63427865e6c70eed`）。详 [实际原收据](host-preflight/driver-safe-result.json)、[已脱敏实际请求形状](host-preflight/relay-state.json)、[独立物理闭证](host-preflight/closed-host-audit-safe.json)、[合同](host-carrier/approved-probe-contract-host.json)。独立实际源类型检查 0；本机原预检 test exit 0 仅表示正确取得本机不可发行的原收据，不能理解为模型资格成功。本轮 host fixture 仅用过程内生成的合成 AES-GCM 密文存储，不声称真实系统安全存储（S）。

## 2. 独立新真实 Model Hub 连接在资格前置失败，保留原 UNKNOWN

根据用户已授权的隔离供应商测试，独立新真实 host 流程通过固定 Model Hub 合成范围中转仅发行了 **1** 个实际 `wy_ping` 连接检查。原请求 07:16:28 UTC 发出，约60秒后 M13 已有连接测试的自动第二次请求触发本机 concurrent ingress 守卫；**第二次没有外发**。原外部中转在约120秒完整截止记录 `upstream-idle-timeout`，从未得到 HTTP 状态、没有确认结果，按原 UNKNOWN 保留。不做原键或等效未知业务重放，不把网络超时归因为模型业务错误；这也不是本轮改动导致的已知产品行为变更（M13 现有合成连接重试规则保留）。

[实际安全投影](host-original-unknown/driver-safe-result.json) driver exit 1，但真实应用服务和物理库已正常关闭；中转正常 exit 0，[独立原时间线闭证](host-original-unknown/closed-host-connect-unknown-audit.json) 验证原请求未重发、无后续 qualifier、0 Profile/Work/Run/AgentTask/Attempt、无监听/DB holder、无 WAL/SHM，物理库只读哈希不变，`quick_check=ok`、0 外键违规。没有新外部请求，也没有读取或归档真实 Key、私有 DB、原网络响应内容或原始诊断。原原因仅限已观测的连接结果未知；不能推断供应商侧是否已处理或实际扣费。

## 3. 真 App 本机公开协议路线验证成立（不是实际供应商资格或 OS 密钥存储）

现行产品原来就支持固定 `magpie` preset、`http://127.0.0.1:3425/`、`api-key` 的公开本机协议；[DEV101 已真实使用该功能](../M17-M18_DEV101_20261209/README.md)。本轮独立监听此前为空，全部 HOME/CLI HOME/XDG/配置/working/project/userData 使用本轮全新私有目录，不用日常账号、Keychain、不设 mock keychain。最终载体的 relay 和 driver 都只准 `preflight`，任何 live 配置硬拒，0外部。起先旧预检监听未收到任何请求即正常退出并保留 [0请求原状态](magpie-actual-preflight/unused-zero-request-first-listener.json)，未开 App；随后新物理根、新 identity、最终本机专用脚本实际执行，不覆盖/复用旧请求。独立 [21 项公开路线纯核对](prepared-carriers/magpie-carrier/magpie-pure-test.json) 及 [2 个静态](prepared-carriers/magpie-app-qualification/cdp-lexical-preflight.json)、[5 个动态](prepared-carriers/magpie-app-qualification/cdp-dynamic-preflight.json) CDP 表达式预检通过。

[真实 App 结果](magpie-actual-preflight/evidence/result.json)：当前实际包、实际独立账号为空、真实固定 CLI 2.1.334 正常被发现，实际 `saveProvider`（公开预置，非本例被测的 AI 草稿保存动作）及实际 model check 一条本机合成回执，通过真实生产服务创建 exact Profile。真实 DB：`secret_ref IS NULL`、`app_secrets=0`；公开预置的 `hasKey` 表示该公开内置路由可用，不代表已保存私密 Key。通过实际真实界面 [当前未验证](magpie-actual-preflight/evidence/01-current-unverified.png) → [原计费警告与确认](magpie-actual-preflight/evidence/02-original-actual-qualification-consent.png) → [原真实失败状态](magpie-actual-preflight/evidence/03-actual-original-qualification-not-verified.png)，获取真实当前 native 请求，2 本机 READY+3 次原本机停止，0 外部、原失败无 proof、0 Work/Run/Task。新的真实包 E 前置完整正常 exit 0、renderer error 0、无残留自有 PID/监听/DB sidecars、物理 DB `quick_check=ok`；[独立闭证](magpie-actual-preflight/closed-magpie-app-audit-safe.json)、[真实本机请求](magpie-actual-preflight/relay-state.json)、[新同传输前置合同](magpie-actual-preflight/approved-probe-contract-magpie-app.json) SHA-256 `5f134e1b5d909360646a5d10071638ca554700ce1046ec957c3673340332ad87` 。此证明无存储凭据的现有功能能进入原生真实界面、并可继续后续独立业务测试；绝不替代用户已另行批准的系统钥匙串测试、真实供应商模型、压缩后保续或正式 Work，也不据此新增整例通过。原未知外部请求不重发。

## 4. 依赖共用资格的 B050 准备（未实际执行）

执行者独立列出精确同一实际 Profile 已认证后才能进入的 B050 受控原生读取闭环。 [交接](prepared-B050/HANDOFF.md) 与 [最终静态清单](prepared-B050/safe-archive-manifest.json) 保留 11 个安全文件、原冻结关键源一致，三次 strict TypeScript exit 0、8 个离线拒绝检查通过。限定实际负责人及 B 不同于 A、原成员/当前真实读取合同、原候选和用户批准的重要规则、仅实际本机 B 当前授权内的 catalog/read、实际原 SDK 结果、原 native binding/generation/item 身份及完整 122B 内容、真实取消排空；不授权外部内容或其它效果。现仅静态候选和严格拒绝规则，**没有实际原生读取、没有 Work、没有任何新增正式 B050 通过**。旧数据/未知不恢复。未来必须由合法真实资格与实际当前 Work 的严格本机传输前置触发，不把 fixture 或准备作为原生业务验收。

## 5. 同供应商独立非生成传输诊断

另做一条无凭据、无正文的固定 HTTPS origin 根路径 `HEAD`，这不是原生成请求，也未调用生成 API。 [结果](host-original-unknown/transport-head-diagnostic.json)：连接/TLS阶段分别约0.0002秒/0.379秒，20秒未收到 HTTP 首字节（curl exit 28，无HTTP状态）。这只佐证当前该路线无及时 HTTP 响应，不能说明服务端最终是否处理原生成请求，也不能凭此宣布供应商整体故障。不重放原未知请求、不依此认定费用为零。

## 6. M17 后续真实生产开发与验收的实际缺项，不继续只围绕供应商等待

独立 [现行软件候选/可信验证接点审查](m17-project-text-review/REPORT.md) 按当前 R1.0/A2.0 与真实源码梳理出：现行生产 `NativeDocumentWorkRuntime` 完整作用域限宿主私有文档、明确提交版本的项目只读材料；现有真实本地 Git 文本候选和原意图/物理/终态持久化组件没有正式受管软件接线，`software-test-observation` 只是已验证事实的纯评估器，不是实际可信软件 runner/reporter 或验收签发 authority。故当前软件作者/实际自测/独立软件验证等不是仅缺一个界面点击或模型测试，尚有明确生产能力缺口。保持现有软件准入拒绝，不擅自改需求、不把原生身份或宿主自动候选充作真实软件作者。

后续在供应商公共资格真实依赖暂时不可核时，M17优先安排可独立开发、验证的原安全能力：①先冻结原有明确用户确认、实际项目物理根/版本和独立有限写授权（不能从 read 权限推导）；②真实当前 actor/完整读取门/原请求键下的单候选登记；③明确宿主实际候选与原生执行目录的区别、精确 Git 资源协调，保持未明操作和既有权限；④独立真实候选证明通道，不放松普通 Git/当前工作目录和独立审核判据；⑤可信验证必须有单独明确原 runner、冻结当前版本、实际启动/终态与独立真实报告，先做有界惰性文本/实际完整性检查，不授权未知脚本或网络，不冒软件测试。文档报告列明红先测法及何时不允许启用正式 Work。真实多执行器软件写入、自测、独立 QA 及 S/E 仍按 A027、A041、A077 等原合同，不在此缩减。此为只读接点审查，本轮无相关生产新增、不计正式通过。

### 6.1 原实际组件组合红（不是用户日常流程复现或真实 Native 准入）

按上述审查，从 DEV116 当前冻结源独立 clone，仅为测试新增 [一个真实本地 Git/SQLite 组成断言](project-candidate-composition/composition-test-addition.ts)，未动生产源码或旧测试；原测试 SHA、追加后 SHA、唯一实际选中用例与完整失败摘要见 [实际红证](project-candidate-composition/composition-red-safe.json)。实际 `BotProjectTextCandidateLedger` 用既有独立受控授权夹具完成真实物理文本候选、且原项目正文和原 native private `tasks.cwd` 确切不变。通过现行实际 `M14BotResourceAuthority` + 明确受控仅记录观察的 policy，在候选之前无 worktree、私有资源可核；完成 candidate 后现行通用查询把这个独立物理 candidate 识别为执行 worktree，导致私有资源仍被拒。所有前置断言通过，唯一预期组合断言实际失败，0正向、1失败、112按过滤未跑。这个红说明现有两个已有组件不能直接安全接线，不是现行正式准入错误或已真实 native 项目写入；当前 fail-closed 合法，禁止把普通路径/目录存在当安全例外。下步只用独立原候选真证明和原实际资源身份建立区分，不能为了绿测普遍放宽原 worktree/ACL/Git。当前无生产修复、无正式整例增加。

## 7. B003/B010 真 App 本机草稿前置及原生工具异常中止（0 个草稿）

独立 [静态本机专用批次](draft-local-preparation/HANDOFF.md) 固定四个本机观察意图，真实生产 source seam 38 正向、54 拒绝与 4 predetermined response，精确公开 `magpie-claude`、所有真实 official 六目录授权只在本机，0 外部；不替代供应商。运行 [独立真实 App](draft-local-actual-stopped/actual/result.json)：新全私有 HOME/CLI HOME/userData、现场物理 PID `5090`，两独立项目及先决 P1 三成员/原取消历史和私有记忆为合成 fixture；真实生产公开本机 Profile/一次合成连接检查确切 200，0 app_secrets/资格/Run/Task。真实页面 P2 团队来源下拉 `AI 辅助草稿` 目标、唯一物理 test window 已发现且实际前台稳定 3202ms，[真实原 handoff](draft-local-actual-stopped/native-01-ready.json)。随后 CUA 的首次 exact-package `getApp` 因会话重置未执行；第二次返回 timeoutReached、没有成功窗口绑定或任何 native 按键/点击/选项回执。原独立 driver 随前台失去而立即停止、实际 App 正常 exit 0（不是 driver 成功），[失败页](draft-local-actual-stopped/actual/failure.png) 原来源仍为 AI 软件研发团队；B003/B010 两条本轮均未进入真实草稿发行、未采用或保存。在原 handoff 只有 1 本机连接，0 外部，0 AI，正常关停自有 relay，独立只读 [实际闭证](draft-local-actual-stopped/actually-closed-local-audit.json) 无原进程/DB holder/监听/sidecars、全部原六官方和 P1 保留、0新 Work/Run/native execution。**原失焦不续发或重开。**

**异常：** 原生工具超时期间观察到另一个同一私有测试包可执行 PID `6542`，由 launchd 启动，原生物理出生 `darwin-proc-v1:1796801736:53637`、仅一个可执行 argv、无隔离 data/inspect/debug 参数。时序与 CUA `getApp` 自动启动行为吻合，不能确认工具具体内部回执。不是本轮合法隔离启动；无任何 CUA 测试输入发出。先尝试准确应用退出守卫未确认 AppKit 目标、未发送 quit；再次核进程准确启动出生和私有路径，对**仅该额外进程**发送常规 SIGTERM（非强制 SIGKILL），随后精确 helper 与所有私有包进程路径、原本机端口均无残留（非原验收正常退出）。异常进程的系统句柄检查确认 4 个相关 DB 句柄、含非本轮隔离目录。仅分类文件句柄名称，未记录/输出其路径或读取数据库内容，**无法确认默认/其他数据库是否有启动写入、是否有其它未知效果；不得据此保证日常数据无变化**。未操作日常 App、未重启、未修改/恢复任何日常库，已即时告知用户，记录 [非正式异常进程清理](draft-local-actual-stopped/extra-process-cleanup-safe.json)。从此停用会自动 launch 的 CUA path/name 选择方式尝试此类已运行私有应用，不再在未知身份窗口上点击；维持原前台授权/失焦守卫，后续只做独立后台/宿主工作，确需可靠原生前置另行处理，不绕权限。不把该额外进程计入测试结果或 0 外部的独立监听边界。

## 8. 联合正式账

[唯一原合同执行记录](../../执行与缺陷记录.md#a20-正式联合执行账) 更新 A005/A011/A027/A038/A039/A088/A090、B003/B010、B050 的局部实际/准备与缺项，原层级和步骤未改；本轮没有新增完整正式通过。两个真实独立本机前置、唯一已发行未知外部请求、另一本机 B 前置中止和独立工具异常、及独立只读后验分别归账。
