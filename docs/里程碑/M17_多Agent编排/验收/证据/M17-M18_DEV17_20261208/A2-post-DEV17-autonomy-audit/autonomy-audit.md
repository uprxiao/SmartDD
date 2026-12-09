# A2.0 联合正式账：173未闭项逐条离线自主性审核

逐条审核而非执行/通过；唯一基线为实际冻结的现行联合账快照；不修改公共账，未操作UI，不启动真实模型/日常实例/外部连接；候选须再以正式原层级取证。

快照：
- `ledger.md` SHA256 `94eef8a60a48b6bb0ec3780c3072fbf53641edd395a575e14c386b61bd805c97`
- `m17-contract.md` SHA256 `ba545bbac34647d1fc92cba1524b420f5726ae4d22119a7d66200338c980e5c3`
- `m18-contract.md` SHA256 `60b0aabe3dcc12bc7c8e589318aa057e120dfae19017eea6e1a6de9b577a9197`
- `rows.json` SHA256 `cde20bec4e2cac53ae49832212138ef60734083957829d21561d6d8ad5449d1b`

187=14 既有整例通过＋170部分＋3阻塞；**现阶段新增整例通过 0。** 7个 P0 是建议真App闭环，不表示已通过；P1须真实条件。

- **P0_LOCAL_APP=7**：优先：合同本身允许本地无模型，真App剩余；并非已过；M17-A015, M17-A079, M18-B015, M18-B018, M18-B032, M18-B033, M18-B034
- **P1_LOCAL_APP_SYSTEM=3**：次优：本地真App+实际物理/S，现有授权和真实scope足则可完成；M17-A081, M17-A082, M18-B052
- **P1_LOCAL_HOST_CONDITIONAL=2**：本地实际host/进程可补；全例另有前置或手动恢复，不能提前计整例；M17-A063, M17-A087
- **P2_REAL_OLD_BUILD_CONDITIONAL=3**：需可追溯实际旧构建/旧历史，再做真实升级；不得用日常DB或合成替代两Build；M17-A083, M18-B063, M18-B068
- **P2_QUALIFICATION_OR_STATE_CONDITIONAL=11**：真App操作可推进；真实合资格模型/accepted/实际在途/原收据等仍是完成前置；M17-A014, M17-A016, M17-A017, M17-A080, M18-B006, M18-B016, M18-B022, M18-B023, M18-B024, M18-B031, M18-B067
- **LOCAL_HOST_PARTIAL_ONLY=14**：可独立补本地Git/物理host/数据/I/S，但现行合同仍明确需真实native或授权层；M17-A025, M17-A033, M17-A039, M17-A047, M17-A053, M17-A055, M17-A060, M17-A061, M17-A071, M17-A107, M18-B036, M18-B045, M18-B046, M18-B062
- **LOCAL_APP_PARTIAL_ONLY=70**：已有局部U/I/E或可继续本地界面；完整合同仍需要真实native/AI/供应商/授权/真实业务；M17-A001, M17-A004, M17-A006, M17-A007, M17-A008, M17-A009, M17-A010, M17-A019, M17-A022, M17-A028, M17-A040, M17-A042, M17-A045, M17-A048, M17-A050, M17-A051, M17-A052, M17-A054, M17-A056, M17-A057, M17-A058, M17-A059, M17-A064, M17-A065, M17-A066, M17-A068, M17-A075, M17-A076, M17-A084, M17-A085, M17-A086, M17-A092, M17-A093, M17-A096, M17-A097, M17-A099, M17-A102, M17-A104, M17-A105, M17-A106, M18-B001, M18-B007, M18-B010, M18-B011, M18-B013, M18-B019, M18-B020, M18-B025, M18-B027, M18-B028, M18-B029, M18-B030, M18-B039, M18-B040, M18-B041, M18-B042, M18-B044, M18-B047, M18-B049, M18-B050, M18-B051, M18-B053, M18-B061, M18-B064, M18-B070, M18-B072, M18-B074, M18-B075, M18-B078, M18-B080
- **PURE_UI_NATIVE_REQUIRED=7**：原层级仅U/I，但实际native、专业语义或真实provider证据属于该I本身；新增合成不补整例；M17-A021, M17-A032, M17-A036, M17-A038, M17-A043, M17-A067, M17-A073
- **REAL_USER_OR_AUTH_REQUIRED=7**：本人或真实有权决策/外部授权/预算或真实专业过程必要；当前不要求本人；M17-A034, M17-A035, M17-A046, M17-A069, M18-B003, M18-B043, M18-B065
- **PRODUCT_REVIEW_PENDING=1**：真实项目无Task owner正向接线待评审；不造Task/不借他人权限；其余E/S亦未全；M18-B035
- **LEDGER_BLOCKED=3**：原账明确阻塞：所列实际原生负责人/执行器/ACL前置缺，不能由本地宿主夹具替代；M17-A018, M17-A027, M17-A041
- **NATIVE_OR_PROFESSIONAL_REQUIRED=45**：原账明确实际native/provider/专业原始执行、真实S/E或原生权限，排除无模型完成；M17-A002, M17-A003, M17-A005, M17-A011, M17-A023, M17-A026, M17-A029, M17-A030, M17-A031, M17-A037, M17-A044, M17-A049, M17-A062, M17-A070, M17-A072, M17-A074, M17-A077, M17-A078, M17-A088, M17-A089, M17-A090, M17-A091, M17-A095, M17-A098, M17-A100, M17-A101, M17-A103, M17-A108, M18-B021, M18-B026, M18-B037, M18-B038, M18-B048, M18-B054, M18-B055, M18-B056, M18-B057, M18-B058, M18-B060, M18-B069, M18-B071, M18-B073, M18-B076, M18-B077, M18-B079

## 优先逐条实际判据与现有具体入口

### M17-A015 · U/I/E · P0_LOCAL_APP

纯本地候选；F4 控钟过期全部五入口与无 Run 等已实证，剩从 UI 原来源历史查 exact 原键、expired 原因与不复活；只用独立实际 DB 生成过期记录，不构造已接受或原生任务。

原前置：F4 冻结真实实现时限、可控时钟夹具，未到期/到期/不可信时间及原终结项
原步骤：1) prepare 后在期限前查询；2) 分别在截止后调用同键重放、get、list、withdraw、accept，而非依赖清理器；3) 模拟回拨/重启原过期项与时钟不可核时接受；4) 从 UI 原来源查历史
原预期：到期原子终结 rejected/expired、无 Run；所有入口同判定且原 expired 不复活/变 withdrawn；不可核时限不接受；历史列表保留精确原因/原键

实际剩余：本地U/I通过，E未执行。

可复用本地入口：
- `R/DEV08-A-formal/qualification-and-clock/plan-service.test.ts` (fixture-source, exists=true) SHA256 `1ee6764988436f1a0c081d72e0a7aa261d24b41ccd782b7564b499c35ea16120`
- `R/DEV08-A-formal/qualification-and-clock/work-launch.test.ts` (fixture-source, exists=true) SHA256 `2662f4a3e8dc1101b56f955ac466873a68992dff5637a4ef7d0420d677490093`
- `R/DEV08-A-formal/formal-dev08-a-results.json` (existing-evidence, exists=true) SHA256 `4f52b6dd0ca47336c500dcf5f80092f6b63ac11268051bbbc2267545c5df5c75`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M17-A079 · I/E · P0_LOCAL_APP

原合同前置明示“不真实连接外部系统”；实际 Host 未登记受管操作 inert 负例、外部0已有。剩真实 App 查唯一官方团队/项目入口、工具配置与旧普通任务既有合法入口，只核可见可达，不连接外部、不作请求。

原前置：F0/F1 官方模板/自定义配置及历史已存在普通入口（不真实连接外部系统）
原步骤：1) 查官方模板及项目启动入口/工具配置；2) 试未经本期授权以负责人计划调用禅道写读/发布能力；3) 检查实际 Host 权限拒绝和无正式外部请求；4) 验证旧普通任务原有已合法入口不受新 Bot 规则误删
原预期：仅一套官方内置软件研发团队，不额外预置其他官方团队/备用 Bot；不把历史禅道场景作为新增 M17 可执行模板或验收门，无未经许可外部读写/部署/独立编排；旧产品已合法能力按既有授权保留

实际剩余：App 真实启动配置/旧普通外部合法既有入口未实际点击或连接；E缺。

可复用本地入口：
- `R/DEV09-A-next/phase1-initial-fixture.ts` (fixture-source, exists=true) SHA256 `e3cf5e71b72255031c9c49303c268772c3e8fd1136a4af798d4fe7a43e674359`
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`
- `R/DEV17-E-root/B004-exact-webp-driver.mjs` (driver-source, exists=true) SHA256 `1da54f0b20ae94d2b35a5a42a00568844e15e5b268b1d40b67f03fc656f8eae6`

### M18-B015 · U/I/E · P0_LOCAL_APP

原C1没有模型运行前置。真实打包App取消/no-op；两独立窗口同expected revision并操作CAS；受控合法物化/事务失败、重开且原有效历史不变。故障注入须单独取证、不可冒未改变包环境。

原前置：C1，已有v1及两个并发编辑窗口；受控物化/事务失败。
原步骤：1. 打开后无变化点击保存并核版本数。
2. 编辑后取消，再用两窗口先后保存旧expected revision。
3. 对有效保存注入受控文件/DB失败，重新打开查看。
原预期：无变化/取消无版本；过期基线冲突不覆盖；失败不移现行指针，孤立stage按核实恢复，原历史完整。

实际剩余：E：真实取消、双窗口旧保存、受控失败并检视原状态（故障层区分）。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B015-ui-noop-conflict.json` (existing-evidence, exists=true) SHA256 `085b555396da455e5cd7ee9a7b6900635de8c32082680eeb77ef88f893966656`
- `R/DEV07-B-formal/evidence/B015-instance.json` (existing-evidence, exists=true) SHA256 `ad3084eb017c7f2015e116adf15683fbc0c2cd54d84c68f2021e9b2fd620193d`
- `R/DEV07-B-formal/evidence/coverage-final.json` (existing-evidence, exists=true) SHA256 `4b43565a2bf93933b2080443a725d7f365091da8c10c7b75bfe38e04bb3db2a7`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`
- `R/DEV15-E-root/B002-final-driver.mjs` (driver-source, exists=true) SHA256 `5126cda6601f12fea22b0ed830a6fe99fc5d631ee5343f24196a845f0826303f`

### M18-B018 · U/I/E · P0_LOCAL_APP

原步骤3是“撤销升级权限或使B失效”的OR。合法使用独立无效B而非扩大/撤销真实系统权；真两窗口 v2预览→v3/当前配置漂移→旧确认冲突；无效B阻断、当前指针无变化。已有U/I，缺真正E。

原前置：C1，A预览目标v2后有v3，另有撤权或无效B夹具。
原步骤：1. 打开v2更新预览。
2. 另一授权操作保存v3或修改A配置，再确认原预览。
3. 独立撤销升级权限或使B失效，尝试确认，检查旧指针。
原预期：准确目标/expected revision冲突必须重核或重预览；无权限/无效依赖不扩大权限或默默替换，不生新有效版。

实际剩余：E：两窗口真实操作及提示；真实权限授权撤销需要正式本机授权环境。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B018-ui-stale.json` (existing-evidence, exists=true) SHA256 `78835a118b8c5f6f784a11df97e70b1cde6b154e5182ee52965e36b163732fe7`
- `R/DEV07-B-formal/evidence/B018-guards.json` (existing-evidence, exists=true) SHA256 `dfb9390065700fd8054d61c79dc24519ecd3724aec3e4b3207e77d34dd9157b3`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`
- `R/DEV15-E-root/B002-final-driver.mjs` (driver-source, exists=true) SHA256 `5126cda6601f12fea22b0ed830a6fe99fc5d631ee5343f24196a845f0826303f`

### M18-B032 · U/I/E · P0_LOCAL_APP

已有真四配对和计算样式，余原支持的右键全菜单/各组清单、组收起/恢复、实际拖放前后核文件/UI态。仅真实 Electron 交互，若某拖放必须系统则按已有S授权，不借用renderer替代。

原前置：C1，相同根目录、长文件名、嵌套/多类型文件；1440和980、浅深。
原步骤：1. 在普通M14与群均打开相同真实目录，各取相同根、行/箭头/图标、缩进、行高、字体/边框/间距计算样式及截图。
2. 实际展开收起、选择/悬停/键盘焦点、筛选、长名滚动/提示。
3. 打开文件标签、切根、支持的右键与拖放，比对前后状态。
原预期：与原任务树逐项一致，左对齐、原变量/焦点/交互；群 CSS 不染原区，不加重复项目标题；可执行的原操作不退化，不能用截图相似替代组件复用证据。

实际剩余：拖放、原合同剩余菜单/某组收起还原；不提前计整例。

可复用本地入口：
- `R/DEV12-E-B/files-final-targeted-driver.mjs` (driver-source, exists=true) SHA256 `df5d73cb4250ca09321fe332786e301bc39a468626fbd660e4cfd0162394b7ff`
- `R/DEV12-E-B/files-targeted-driver.mjs` (driver-source, exists=true) SHA256 `2325e8cda385d0eb85b876a764ff8e2ed8599cc9f8959978d6868047cda678ce`
- `R/DEV12-E-B/DEV12-E-B-coverage.json` (existing-evidence, exists=true) SHA256 `d70f09002ecb72c0d8b0adfe631fde218c81969e74deed480373be5b8095962f`

### M18-B033 · I/E · P0_LOCAL_APP

真正不同 worktree、同名且不同hash；由原Task按钮和群消息实际打开精确lease/内容，关闭再原消息重开、查真实计数不派发/停止。已有两项目/alternate root真实E不是实际worktree全链。

原前置：C1/C2，P1/P2及不同工作副本同名 docs/spec.md 但内容哈希不同。
原步骤：1. 从确认稿链接打开P1文档，核实际root lease/内容和tab。
2. 从另一Work/项目链接打开同名文件，核对应实际来源。
3. 关闭再从原消息重开，查看运行计数。
原预期：精确 project/task/worktree 归属/文件内容；标签路由原服务，不误开同名另一工作或主根，查看不派发/停止。

实际剩余：不同实际 worktree/原Task按钮真实E完整链。

可复用本地入口：
- `R/DEV11a-app-driver.mjs` (driver-source, exists=true) SHA256 `b0e35d744e3bec407b2030f2749e6637f7f0a19bf4de5c380bf194fdac9a6b68`
- `R/DEV12-app-driver-2.mjs` (driver-source, exists=true) SHA256 `7c233ccc5ceff69854a569c9f282661119d2153fbab3c6958898227011b30d70`
- `R/DEV12-E-B/files-final-targeted-driver.mjs` (driver-source, exists=true) SHA256 `df5d73cb4250ca09321fe332786e301bc39a468626fbd660e4cfd0162394b7ff`
- `R/DEV12-E-B/DEV12-E-B-coverage.json` (existing-evidence, exists=true) SHA256 `d70f09002ecb72c0d8b0adfe631fde218c81969e74deed480373be5b8095962f`
- `R/DEV17-source/src/main/core/bots/plan-service.test.ts` (fixture-source, exists=true) SHA256 `e7a5b3abbf37a037829b648288205255296922762a3ceca09884009d1af5d76e`

### M18-B034 · U/I/E · P0_LOCAL_APP

回原物理绑定测试库，不复制gate。真实V1/V2内容、只读和跨项目已实证；需原完整diff/附件与原链接撤权/不存在来源的实际UI动作、回V2，保持物理hash/历史和lease；禁止使用日常文件。

原前置：C1/C2，当前V2和旧V1同路径不同SHA，另有已撤权或缺失成果。
原步骤：1. 从成果V1/V2分别打开精确版本和差异/附件，核内容hash。
2. 在历史只读视图尝试编辑/保存并核磁盘。
3. 从错误项目或已撤权/不存在来源定位，切回合法当前V2。
原预期：旧版不会退回最新同名主目录文件，显示只读版本/来源；越界/缺失明确不可用，历史编辑不起效；原打开、Diff、文件权限/lease真实生效。

实际剩余：历史原完整 diff/附件/原链接权限撤回与实际动作；保留驱动/工具事件记录。

可复用本地入口：
- `R/DEV14a-E-root/B034-history-driver.mjs` (driver-source, exists=true) SHA256 `42bf39daa21ccdf17e10a186da9d5167850782820e91178cd3b2de440aca30fb`
- `R/DEV14a-E-root/B034-history-final/result.json` (existing-evidence, exists=true) SHA256 `edd53f6fa3a53d11b82588577bfcc8a5e1eebd79582e3e6bb0f3d4967c29d8a7`
- `R/DEV12-E-B/history-targeted-driver.mjs` (driver-source, exists=true) SHA256 `ee8b5649f6746216c4b609a2980e8f2bbb08cada894cb22e35fc9f8548fc9f6b`
- `R/DEV12-E-B/DEV12-E-B-coverage.json` (existing-evidence, exists=true) SHA256 `d70f09002ecb72c0d8b0adfe631fde218c81969e74deed480373be5b8095962f`

### M17-A081 · I/E/S · P1_LOCAL_APP_SYSTEM

可和 B032/033/034 共安排实际App；两个合法独立Work真实文件、历史版本、实际FileWorkspacePanel、重新选择与真实授权撤回/不可用。仅已授予私有scope内；需要实际原生lease或后台任务时若无真已拥有状态则仍部分。

原前置：F1/F5 两 Work/项目、真实产物和旧版本文件；可获权/撤权路径
原步骤：1) 原任务与群分别用原右侧按钮打开 FileWorkspacePanel；2) 从群/成果打开当前文件及有权历史引用，实际浏览、筛选与打开；3) 切工作或撤权，尝试旧来源访问；4) 核文件服务/真实 path、历史 version 和工作目录
原预期：复用原文件树/原权限服务，引用绑定真实 Work/当前或明确历史 Artifact 版本，不跨项目、不因历史引入新权限；侧栏布局/主题/树行为按M18实体验收；切换不改变后台任务

实际剩余：真实 App 文件按钮/面板与真实 native lease/撤权 S/E。

可复用本地入口：
- `R/DEV09-A-next/phase1-initial-fixture.ts` (fixture-source, exists=true) SHA256 `e3cf5e71b72255031c9c49303c268772c3e8fd1136a4af798d4fe7a43e674359`
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV12-E-B/files-final-targeted-driver.mjs` (driver-source, exists=true) SHA256 `df5d73cb4250ca09321fe332786e301bc39a468626fbd660e4cfd0162394b7ff`
- `R/DEV14a-E-root/B034-history-driver.mjs` (driver-source, exists=true) SHA256 `42bf39daa21ccdf17e10a186da9d5167850782820e91178cd3b2de440aca30fb`

### M17-A082 · I/E/S · P1_LOCAL_APP_SYSTEM

前置明确私有loopback、真实Git、独立PTY，不要求供应商。原BrowserWorkspace actual page/title/owner、Work diff真实版本、原终端真实cwd/PID/退出及另目标不变。需实际Work scope授权；本沙箱普通loopback/AF_UNIX受限，只由已有获准协调者路径做，不绕过。

原前置：F0/F1/F5 私有本机 loopback 页面、两项目工作目录、真实 Git diff、独立 PTY
原步骤：1) 从群实际成果链接打开原 BrowserWorkspace，核具体项目/Work/授权和真实页面；2) 切另一工作查看原差异视图与 actual integrated/历史版本；3) 使用原外侧终端实际启动获准 PTY，查 cwd/PID、切换与退出；4) 撤权/关闭某目标并核其它工作原面板/进程
原预期：群沿用原按钮及面板/服务，不新建第二浏览器/引擎/终端；文件、链接、diff、终端来源与实际工作/版本一致，跨项目/撤权拒绝，真实进程归属和退出只影响隔离目标

实际剩余：loopback 浏览器/原面板、真实 Work 工具链、PTY/PID/隔离退出 E/S 缺。

可复用本地入口：
- `R/DEV09-A-next/phase1-initial-fixture.ts` (fixture-source, exists=true) SHA256 `e3cf5e71b72255031c9c49303c268772c3e8fd1136a4af798d4fe7a43e674359`
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV14a-E-B/B035-driver.mjs` (driver-source, exists=true) SHA256 `08211cb53786c5b57b6358e6f62804ec61b454c56f9907878259e8159e59288e`
- `R/DEV14a-E-B/B035-expired-targeted-driver.mjs` (driver-source, exists=true) SHA256 `e64185804784719582ce40db489f3209d27d0937552678cf69df834410bad0e1`
- `R/DEV12-app-driver-2.mjs` (driver-source, exists=true) SHA256 `7c233ccc5ceff69854a569c9f282661119d2153fbab3c6958898227011b30d70`

### M18-B052 · U/I/E/S · P1_LOCAL_APP_SYSTEM

只用独立物理库，真实两编辑页同版本CAS（已有合成RPC真组件I，不冒真E）；实际stage/物化/事务故障与重开同宿主、项目合法根物理移动；稳定ID/未知保留、exact hash与journal/S。不能把SQLite断点模拟冒进程中断。

原前置：C3/C5，两个编辑者同版本；stage写入/物化/事务失败，移动P1合法根。
原步骤：1. 两编辑页同时修改同一entry版本，先提交一份后尝试另一份。
2. 在各阶段受控注入故障并重开同宿主，核实际对象hash、journal和active指针。
3. 移动项目根后依据稳定ID读取，观察安全stage清理与未审批/未知留存。
原预期：CAS冲突不丢原有效版，不因路径变化混owner；失败/未知不自动激活，保留历史及未批/unknown，仅确证允许范围清理。真实存储而非原型内存。

实际剩余：进程崩溃切点为私有 SQLite 接缝模拟；真实App异常/移目录重启及S未执行。

可复用本地入口：
- `R/DEV08-B-formal/evidence/B052-two-editors-cas-ui.json` (existing-evidence, exists=true) SHA256 `334b6d6d776da7975ff32be27b38da1556d13201bf9db4657ecc4a9499cad529`
- `R/DEV08-B-formal/evidence/B052-memory-fault-cas-move.json` (existing-evidence, exists=true) SHA256 `100683d2e10139a2b7b3215c33a8ddeb59817df6ab21bbd58f6278975f51dd06`
- `R/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json` (existing-evidence, exists=true) SHA256 `60853ca3f74e58ddc5291a348d12af0c0b2b82ba02e5b21ffac7e709947c4e66`
- `R/DEV17-source/src/main/core/bots/memory-service.test.ts` (fixture-source, exists=true) SHA256 `07ff0fd4d9118bc69d212a9fbd5912dbfc45eaf8da5d92254cf7ab08cae8656d`

### M17-A063 · I/S · P1_LOCAL_HOST_CONDITIONAL

实际两个scope隔离宿主与SQLite peer，不只是两个连接；旧真实owner=liveness物理证据，second候选拒写/拒重复；只停止本轮已授权精确旧子进程和组，另测试子进程不影响；新gate/原恢复/手动继续。若实际业务资源只能靠真实native构造，则停在物理锁部分。

原前置：F0/F4 实际两个隔离宿主/SQLite peer，旧进程已证明仍拥有本轮资源、另一不相关进程
原步骤：1) 持锁且有真实活动旧 Host，启动第二个候选 owner；2) 观察真实维护/执行身份拒绝、无重复派发/无旧 orphan 意图被自动 finalize；3) 停止精确已授权旧 Host并核实际组安全；4) 新宿主核恢复记录及手动继续
原预期：新旧不同时拥有同一业务写权，schema watermark 不替代真实 owner；确认旧物理安全再启动可获权循环，未知占用不能全局放行；不误杀独立用户/进程

实际剩余：真实两个隔离App host业务owner/liveness、原生进程/组不误收口和S尚未执行。

可复用本地入口：
- `R/DEV09-A-formal/recovery/plan-service.test.ts` (fixture-source, exists=true) SHA256 `3452c421b303c1b1bed58421af6fdb2ca552ca01c50c603426ef30b7870055f6`
- `R/DEV09-A-formal/formal-dev09-a-results.json` (existing-evidence, exists=true) SHA256 `f4e258cd0812d93b2919f43bc47135b3935e09aa5371c4bb6f7cb6c154a8595f`
- `R/DEV17-source/src/main/db/managed-client.test.ts` (fixture-source, exists=true) SHA256 `a2ea0a7c99d1bdb8aab43d3455176bb63f9da0cdaa7813d81a081167df1114f4`
- `R/DEV17-source/src/main/db/database-access-gate.test.ts` (fixture-source, exists=true) SHA256 `e937f6d689aa88559daa13589872e41dcaa9618a6281ecbacfc8c9309902dd0f`
- `R/DEV15-A-B002-precondition/precondition-fixture.ts` (fixture-source, exists=true) SHA256 `38be72917d3657d3bda2f8e352a536eb7699030d8a0dc3a958880d2092dc3353`

### M17-A087 · U/I/S · P1_LOCAL_HOST_CONDITIONAL

本组可补的最小独立物理stage-only：不用重复已绿的落盘未登记/commit rollback/同键重放/实际缺失。实际生产 BotContentStore 私有文件SQLite，在预声明窗口中断真实本轮子进程并重开核journal/文件/hash/无注册资格；保留未知，不能借此称其他所有断点、真实App手动继续/native author完整。

原前置：F4/F9，私有 root/journal/SQLite，分别冻结 stage/落盘未登记/已登记回执未返回/已登记文件缺失时的断点
原步骤：1) 在预声明窗口分别中断实际提交，重启核原 Work 与真实 file/hash/journal/DB；2) 按相同原键同意图/异意图分别核对；3) 试让未登记或 hash 不符版本被接收；4) 从确证原字节恢复或由原作者走合法新版，在原工作继续
原预期：未登记无下游资格，已登记只存唯一原收据，不重复派发/文件版本、不覆盖历史；异内容同键冲突，unknown 不重发；缺失/不符可见受阻，按真实事务安全恢复核对，其他已提交不被清理；App 重启仍遵 R09 手动继续

实际剩余：真实stage-only及OS进程强制中断/重启S、新版合法作者native和真实手动继续未执行。

可复用本地入口：
- `R/DEV09-A-next/phase2-content-initial-fixture.ts` (fixture-source, exists=true) SHA256 `c97c71642aeca9aa9f90ca65cae27a5fa2927dc0b80bf01fa18641517c95d96e`
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV17-source/src/main/core/bots/content-store.ts` (fixture-source, exists=true) SHA256 `75c28c4a800936de955cf4af7924cda0e9005c0e625f240fd86b938285e9d76a`
- `R/DEV17-source/src/main/core/bots/plan-service.test.ts` (fixture-source, exists=true) SHA256 `e7a5b3abbf37a037829b648288205255296922762a3ceca09884009d1af5d76e`

### M17-A083 · I/E/S · P2_REAL_OLD_BUILD_CONDITIONAL

需真实可追溯旧快照与真实旧/新构建相同原运行谱系；已有0043/0040实际生产schema私有夹具不是旧真实用户备份。若有独立旧包可真实生成原普通Task/历史、M16 accepted/unknown/原worktree才可复验；不能借日常库或仅改数据库标签冒旧应用。

原前置：F0 原可追溯旧 SQLite 备份私有快照，含既有普通 Task/历史、M16 已有调度 accepted、未完成/unknown 和原工作树
原步骤：1) 记录源/备份SHA、原字段/owner及已有队列；2) 用真实新构建迁移，注入提交前失败和新进程重开，核真实排他维护；3) 对成功迁移验证旧条目/原标识、旧启动防护、正常普通 task/已有定时受理继续/取消；4) 验证失败回滚只适用于可证未产生新业务写入，若已接受保留事实
原预期：真实升级不丢旧 Task/会话/回执、未绑定普通任务不被虚构绑定；两版实际写权排他，不因旧连接还在就假定安全；失败保留原数据及可核恢复，既有队列/定时语义不退化；不新增未授权定时 Bot 产品入口

实际剩余：新/旧实际打包App双进程真实迁移和真实native/S/E，旧实际用户DB未使用，合成生产形状非用户真实备份。

可复用本地入口：
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV17-source/src/main/db/managed-client.test.ts` (fixture-source, exists=true) SHA256 `a2ea0a7c99d1bdb8aab43d3455176bb63f9da0cdaa7813d81a081167df1114f4`
- `R/DEV17-source/src/main/db/database-access-gate.test.ts` (fixture-source, exists=true) SHA256 `e937f6d689aa88559daa13589872e41dcaa9618a6281ecbacfc8c9309902dd0f`

### M18-B063 · I/E/S · P2_REAL_OLD_BUILD_CONDITIONAL

原要求受权复制旧真实库含 tasks/skills/schedule/项目，不读取日常库。若当前有实际独立旧包和它真实产生的旧库，可完成新包迁移、配置后重开/失败恢复/旧客户端保护；现合成生产形状 0052→0053仅旧/新schema I。

原前置：C0/C5，受权复制旧真实库含原 tasks/skills/schedule/项目，备份哈希。
原步骤：1. 在私有复制数据库用真实bundled migration runner启动新包并检查旧数据。
2. 配置团队/实例/记忆后正常重开，检查新旧记录和实际关联。
3. 在独立副本注入迁移失败、执行恢复/旧客户端兼容保护并核备份。
原预期：增量schema及旧数据原样、FK/唯一键和真实文件回执一致；失败不半迁移/覆盖，按保护恢复，旧版不误写新账，未授权迁移不触碰日常库。

实际剩余：真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；旧正式应用/旧客户端完整保护、用户实际旧库备份、真实 App 重开未验；历史跨lane同ms精确先后只有迁移标识，不宣称能恢复不可证的真实先后。

可复用本地入口：
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV17-source/src/main/db/managed-client.test.ts` (fixture-source, exists=true) SHA256 `a2ea0a7c99d1bdb8aab43d3455176bb63f9da0cdaa7813d81a081167df1114f4`
- `R/DEV17-source/src/main/db/database-access-gate.test.ts` (fixture-source, exists=true) SHA256 `e937f6d689aa88559daa13589872e41dcaa9618a6281ecbacfc8c9309902dd0f`
- `R/DEV15-A-B002-precondition/precondition-fixture.ts` (fixture-source, exists=true) SHA256 `38be72917d3657d3bda2f8e352a536eb7699030d8a0dc3a958880d2092dc3353`

### M18-B068 · U/I/E/S · P2_REAL_OLD_BUILD_CONDITIONAL

必须两个真实应用构建、经审manifest v1/v2、用户自建/复制/修改、两实例、冻结工作与独立记忆，选版后重启幂等及受控失败。旧九岗是否存在不强造。只有实际旧隔离Build可独立生成原状态才继续，与当前相同版本内metadata夹具严格区分。

原前置：C0/C1/C4/C5，两个真实隔离应用构建与经审 manifest v1/v2，旧库有官方 v1、用户自建/复制和本地编辑内容、实例 A/B、独立记忆、既有 Work/冻结配置；备份及失败注入点已明确。
原步骤：1. 保存旧构建的实际模板ID、版本、内容摘要、项目实例/复核/记忆、Registry、旧 Work，切换新构建完成实际升级。
2. 查唯一官方研发团队和成员模板的稳定 ID、新修订及新增/更新包；用户自建/复制、本地编辑、旧官方历史（若有九岗/严格策略测试夹具）与现有实例保持；新六岗种子不删除被引用旧模板，实际已冻结 Work 对应旧版。
3. 重新启动验证幂等，独立负例模拟种子/包更新事务失败并核持久数据及恢复；再显式按用户选择应用可用新版，检查当前项目新工作采用本次已批准配置、不覆写其旧关系及记忆。
原预期：官方新版本及来源可追溯，唯一官方团队不重复创建；用户自建/复制、本地修改、既有项目及历史不被静默覆盖，旧工作与独立记忆保留；失败/未知明确保留原状态、不伪造已安装，重复升级不重复登记、不自动运行模型或更换权限。

实际剩余：同一当前冻结版本内的实际旧/新元数据fixture (非两真实app builds)，未做真实旧九岗引迁、完整App安装/升级/系统S；package先安装不声称跨组件安装事务都已核。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B068-upgrade-success.json` (existing-evidence, exists=true) SHA256 `ee716373c24cc6f0bbe9cc8132c523e2f0c797a4fe1c1e91ea1be8c6c1b4dd7f`
- `R/DEV07-B-formal/evidence/B068-seed-recovery.json` (existing-evidence, exists=true) SHA256 `2002f2b6469339fc2a551c5a1544b9ed5cea6d290e415a2c39fa9352237b9eb7`
- `R/DEV07-B-formal/evidence/B068-seed-failure-observation.json` (existing-evidence, exists=true) SHA256 `9ffbc79fc7acdf23fdd2b40985d7b6f6f74de6bc2805d083ee0db4fbc5abd844`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M17-A014 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

U/I withdraw/accept/CAS已绿。实际App有权撤回与重启历史可补E；但B先真正accept、C同时真实withdraw/accept需真实合法可用资格与accepted。未核前只做A的撤回，不计整例。

原前置：F1/F4 A/B 两独立准备，C 双连接竞态
原步骤：1) A 尚未接受时从有权入口撤回后试 accept；2) B 先真 accept 再撤回；3) C 同时 withdraw/accept 并读原收据；4) 重开应用查看历史
原预期：A 原 receipt rejected/withdrawn 且无 Run，禁止复活；B 返回原 accepted，不当作取消 Run；C 只有一份终结状态/原收据，原理由不重写

实际剩余：U/本地 I 通过；真实有权界面撤回与打包 App 复开（E）未执行。

可复用本地入口：
- `R/DEV07-A-fixes-formal/formal-a-fixes-results.json` (existing-evidence, exists=true) SHA256 `edcbdb78471821c4cc487d726a6c7877fc928043ef309e5dfea99ff54f322226`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M17-A016 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

U/I key与漂移/unknown已证。实际UI修正→reprepare、查原键不重发；accepted恢复仍依赖真实有效accept/原Run，不能造accepted fixture当实际原生。

原前置：F4 原配置漂移拒绝、仍 prepared、withdraw 响应丢失、已 accepted 四例
原步骤：1) 让原请求终结拒绝并取原回执；2) 修复配置后用新 clientRequestId 预检，比较旧键；3) 对原未知/未终结请求试换新键重发同意图，再核原键；4) 对 accepted 恢复原工作
原预期：仅明确 rejected 且没有 Run 的原收据允许同意图新 ID；旧准备终结不可复用，unknown 不能重发、撤回无回响应须原核；accepted 仅原 Run

实际剩余：本地U/I通过，E与真实native未执行。

可复用本地入口：
- `R/DEV08-A-formal/formal-dev08-a-results.json` (existing-evidence, exists=true) SHA256 `4f52b6dd0ca47336c500dcf5f80092f6b63ac11268051bbbc2267545c5df5c75`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M17-A017 · I/E/S · P2_QUALIFICATION_OR_STATE_CONDITIONAL

真App重新开、真实原来源三态历史与scope撤权。accepted和真实授权/继续必须拥有，没有不得造；可补prepared/rejected历史E。

原前置：F1/F4 各准备状态实际记录，清 UI 缓存、原无权另一来源
原步骤：1) 建立 prepared、已拒绝和 accepted 三种历史；2) 正常重开且不保留前端 requestId；3) 从原来源查列表/详情并试有权继续；4) 撤权后用旧凭据访问/接受
原预期：不依赖 UI 缓存，原待确认/拒绝/接受按真实状态可定位，只关联已接受唯一 WorkRun；撤权实时生效，外来源不可见/续派，拒绝历史不删

实际剩余：本地数据库和 IPC 边界证明为部分；真实 E 正常重开清 UI 缓存和 S 外来源／实时授权撤回缺。

可复用本地入口：
- `R/DEV07-A-fixes-formal/formal-a-fixes-results.json` (existing-evidence, exists=true) SHA256 `edcbdb78471821c4cc487d726a6c7877fc928043ef309e5dfea99ff54f322226`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M17-A080 · I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

可补真实App四板块/历史导航、真实持久化版本；原需真实生成角色/成果/测试回执，受控I历史不能冒真实专业，不计整例。与 B027-B029/B080 既有driver配合。

原前置：F1/F4 有两 Work、A 单次完成与 V1/V2 返工历史，角色/成果/测试回执数据真实生成
原步骤：1) 在群聚焦某 Work 展开计划/任务/成员/成果；2) 打开实际任务详情，观察交接→原完整执行→成果；3) 切单次/多次历史及当前审核证据；4) 聚焦另一 Work 并从原任务进入同一记录
原预期：四板块映射其真实 Work，计划含整体阶段/依赖/进度、任务列真实已派具体实例；单次无多历史切换，多次保留全部 Attempt；交接/源会话/证据顺序及归属准确，不维护第二套业务账

实际剩余：真实 UI 群四块/任务详情/切换、真实角色和实际截图/原生样本 E 缺。

可复用本地入口：
- `R/DEV09-A-next/phase1-initial-fixture.ts` (fixture-source, exists=true) SHA256 `e3cf5e71b72255031c9c49303c268772c3e8fd1136a4af798d4fe7a43e674359`
- `R/DEV09-A-next/formal-dev09-a-next-results.json` (existing-evidence, exists=true) SHA256 `da5697acdf439e3a71993658ea36979358be43db1a6c10f9a0c41a7def077ac4`
- `R/DEV08-B-formal/evidence/B027-four-tabs-actual.json` (existing-evidence, exists=true) SHA256 `95b4306a56ca610f616df5d5bbf10dadd274422f5cfcaef593cd577aa3e75d1f`
- `R/DEV08-B-formal/evidence/B029-exact-grouped-history-retest.json` (existing-evidence, exists=true) SHA256 `a867990b1443da0b468e932e18b3146ddd15f011c6fa50574ba28583541e5ef4`

### M18-B006 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

协调者另已领B006 E，避免重入。原C4需实际可用Profile/模型/effort及两个合法方法包、一个不可用项；B002合法配置引用不等于可用资格。需已有真实合法选择与完整非官方包即可本地，不触发真实模型/授权扩大；否则还是部分。

原前置：C4，实际可用 Profile 与两个合法包、一个不可用项。
原步骤：1. 打开模型与 Skills，搜索全局纳管目录及 Profile/实际模型/推理档。
2. 挂载两个方法，再移除一项并保存重开。
3. 选不可用模型或包，查看实际状态和预检原因。
原预期：来自本机真实可选配置及 Registry；已选准确保存、版本可追溯；缺项明确，不自动下载/授予权限、不使用节点专享 Skill。

实际剩余：C4/E：实际本机 Profile/model/effort 及真实非官方完整包、不可用方法正反预检；真实加载和授权不得从 synthetic 推定。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B006-service.json` (existing-evidence, exists=true) SHA256 `8c9bf2b83ed4fea5829f393970e4b7cac1eba21991fb4d303297be34573a0350`
- `R/DEV07-B-formal/evidence/B006-ui.json` (existing-evidence, exists=true) SHA256 `1c4f7da2f68e4265f63ffd458990154c04c3fbedae6bf08f3501bc9f2c7ac2e8`
- `R/DEV15-A-B002-precondition/evidence/B002-precondition-handoff.json` (existing-evidence, exists=true) SHA256 `3f597f3d36110e4f1f0b9d43218f15aaaed0faab87601023121e62a2e7613805`
- `R/DEV15-E-root/B002-final-driver.mjs` (driver-source, exists=true) SHA256 `5126cda6601f12fea22b0ed830a6fe99fc5d631ee5343f24196a845f0826303f`

### M18-B016 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

真界面具体A2/隐式默认及历史；实际已批准成员能力、两Work真实可选择资格及失效必须实际。可只补A保存/A2不变/目录/配置；不得合成qualification充完整。

原前置：C1，A/A2同模板v1且承担相同语义角色，A为已配置默认，A改SOP/工作类型/模型；使用审批后的真实成员能力配置。
原步骤：1. 编辑A有效字段后保存，查实例版本和模板。
2. 打开或重新查询L能力目录以及A2。
3. 在独立Work中分别显式合法选A2和无显式选择，核真实选中实例与新旧配置。
4. 移除必要候选可用性，查看能力预检及原已接受工作历史。
原预期：A独立修订、模板与A2不变；新目录及时反映真实可用性/配置摘要及候选/默认；显式合法选择优先于默认、必要能力缺失阻塞，角色标签不授予权限，不修改已有工作。

实际剩余：E 候选具体成员及历史启动配置。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B016-B017-B019-versions.json` (existing-evidence, exists=true) SHA256 `dc0a6b5525c145952164e090269ecff71f4595c6c9261d799c4cd7c6440d9a00`
- `R/DEV07-B-formal/evidence/B016-ui-direct-edit.json` (existing-evidence, exists=true) SHA256 `a05b51ead88b63a7c6b486b680f40e8a90042202c15163b5780c9ea6131d6a09`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M18-B022 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

真界面唯一确认、seen版本与原key；但原唯一实际accepted Run/后续需要合资格真实准备，不以持久合成身份替代。仅补真拒绝/确认界面E。

原前置：C2，稿v1待确认，用户补充导致v2。
原步骤：1. 确认前修改业务边界，查看v2和差异。
2. 试图提交旧v1确认，正式确认当前v2并重复操作。
3. 观察真实prepare/accept receipt及运行详情。
原预期：旧稿不授权新基线，确认精确当前版本；后台预检前无Run，受理后唯一WorkRun，重复/相同已授权基线不二次确认或二次派发。

实际剩余：真实唯一受理/Run 和实际后续。

可复用本地入口：
- `R/DEV08-B-formal/evidence/B022-confirm-version-launch.json` (existing-evidence, exists=true) SHA256 `37aa09f587034a2fafe35d75c8196f29a7906ecad80665f4e05ccdc3b51ea257`
- `R/DEV08-B-formal/evidence/B022-A006-accepted-scope-ui.json` (existing-evidence, exists=true) SHA256 `d214391e54be224141981ef605df5cb07d469054906a8eb6edf6d18e5777eb60`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M18-B023 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

真负例UI可补；必要方法缺项、真实配置漂移已I部分、原接受回执unknown需 actual accepted/仍同key服务，不能把synthetic证明冒production accepted。

原前置：C2/C4/C5，必要Skill缺项、Team配置漂移、接受回执延迟各独立场景。
原步骤：1. 确认合规目标后分别触发缺项及待受理时配置变更，查看群状态。
2. 修复获准配置前先核原准备终结状态。
3. 注入原接受回执未知，重复原键查询而不提交新键。
原预期：显示具体原因、待核实/无Run不伪造执行；漂移须终结原请求再预检，同键同意图取原回执/异意图冲突，未知不重发。

实际剩余：真实运行准入、未知和交互完整层。

可复用本地入口：
- `R/DEV08-B-formal/evidence/B023-original-unknown-receipt.json` (existing-evidence, exists=true) SHA256 `b5e2d9566958534ec0de8a0a61ece4cf6290a793b91dd1e5e1cb5dd77184496e`
- `R/DEV08-B-formal/evidence/B023-preflight-drift-ui.json` (existing-evidence, exists=true) SHA256 `36af4c7ceeee9b914df902a99ea1f15f30a94c01761ecc04a604c0847520a3be`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M18-B024 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

真撤回未接受负例可补；原native合规受理后的停止/系统资源及真安全收尾缺，不能造运行中Task。

原前置：C2/C5，准备已知未受理及受理先发生两个隔离场景。
原步骤：1. 分别在草案、prepared状态执行取消/撤回。
2. 制造受理与撤回竞争并从原Work读取真实回执。
3. 重开历史尝试对已取消项继续，检查是否需新请求。
原预期：草案及明确终结未受理留历史无Run；若已accepted则显示同一Run而非改成无Run取消，停止走真实授权动作；撤回未知不换键。

实际剩余：真正原生受理后的撤销/停止及安全收尾、实际系统权限/E待，局部合成接受证明不以测试代真实启动。

可复用本地入口：
- `R/DEV08-B-formal/evidence/B024-cancel-withdraw-race.json` (existing-evidence, exists=true) SHA256 `d26ec364f781b7be1eae099588df795898cba09f3bffdaabbb48460c23780760`
- `R/DEV08-B-formal/evidence/B020-B030-retest.json` (existing-evidence, exists=true) SHA256 `12e9cea8f4fa04fe7e1d4f3497d369f82592aeaf1958ea8c97566e08737659bb`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M18-B031 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

原任务/群四主题尺寸、栏按钮/终端部分E已证；实际已获权Browser末标签/关闭可无模型，其他真正活动Bot不停止仍需存在真实工作活动。不能用一个假在途状态结整条。

原前置：C0/C1，1440×900和980×720、浅色及深色，正常原任务与群。
原步骤：1. 在原任务及群截图标题栏，收起时检查三个原按钮。
2. 打开右栏、最大化/还原并观察标题栏标签位置。
3. 打开底部终端抽屉再收右栏、复开及关闭最后网页标签。
原预期：只一套原控件且展开复用标题栏，无新增一级文件页签；最大化/还原/终端与开合遵现有行为，窄窗口不挤坏任务区，其他Bot不停。

实际剩余：已有合法 browser owner 的真实末标签、与 Bot 活动并行及其它真实业务状态。

可复用本地入口：
- `R/DEV11a-app-driver.mjs` (driver-source, exists=true) SHA256 `b0e35d744e3bec407b2030f2749e6637f7f0a19bf4de5c380bf194fdac9a6b68`
- `R/DEV12-app-driver-2.mjs` (driver-source, exists=true) SHA256 `7c233ccc5ceff69854a569c9f282661119d2153fbab3c6958898227011b30d70`
- `R/DEV14a-E-B/B035-driver.mjs` (driver-source, exists=true) SHA256 `08211cb53786c5b57b6358e6f62804ec61b454c56f9907878259e8159e59288e`
- `R/DEV09-B-formal/evidence/B031-B036-expanded-layout-route.json` (existing-evidence, exists=true) SHA256 `b086d1c17a970e07e324e9ba74099f8cfeb8494e8f730f347685590cf6f85c44`

### M18-B067 · U/I/E · P2_QUALIFICATION_OR_STATE_CONDITIONAL

配置两团队真实角色关系、保存和跨项目/自审负例可补；原必须实际发起要求复核Work、冻结真实合资格成员/规则、实际动态门，真实资格未有不能闭。

原前置：C1/C4/C7，两独立项目未组队，同一当前六岗种子、明确条件规则与槽位关系，另有缺主架独立审核者/缺产品覆盖审核者的场景。
原步骤：1. 两项目按完整阵容创建，核主架实际参与→本项目独立架构、普通功能研发→本项目独立架构两维实现审、QA 当前用例→产品覆盖；普通 Bug 默认关闭，开启时选择具体合资格独立实例。核各规则身份/版本/来源、无跨项目 ID，条件不命中不强制全员。
2. 发起真实要求复核的 Work，确认实际冻结成员/团队规则版本而非名称或模型；核正确绑定的特定当前版、缺条件的诊断与实际门。
3. 验证未选择有效目标、重复同名成员、自审/跨项目、错误资格及规则编辑越权负例；缺项不自动加/换人；修改有效关系或普通 Bug 开关、保存新版本，核另一项目/在途旧 Work 不变及新工作才生效。参见 B076/B077 实际链。
原预期：角色绑定及独立责任准确映射当前项目具体实例；主架参与强制配对、实现双维和产品覆盖的默认关系有效；缺项目成员/资格阻塞有关任务，现有单 B 与同检查去重。无跨项目/自签/不受权修改、规则未来生效、冻结历史不变。

实际剩余：真实不同模型/实际E，原始正式临场错误角色资格和动态门（另见B069/073业务红）未完成；不把关系配置当自主调度。

可复用本地入口：
- `R/DEV07-B-formal/evidence/B067-runtime-plan.json` (existing-evidence, exists=true) SHA256 `7513ab698488bb19b7d9b3d48d850dcc1758e1233c9009fea6d5319b113eb9ac`
- `R/DEV07-B-formal/evidence/B067-ui-defaults.json` (existing-evidence, exists=true) SHA256 `19d307b1954229a8b6c34550c5373787de4d143ee26e066574f13e392932b5a6`
- `R/DEV07-app-driver-fixed.mjs` (driver-source, exists=true) SHA256 `b483e34f34f139f2bbc16d8b3deab6f28a2ff395f6d8479f6d37050ec5a73a26`

### M18-B035 · I/E/S · PRODUCT_REVIEW_PENDING

实际真实合法Task A/B独立页、关闭、重开、归档过期阻断已有。草案无Task正向真实owner接线仍待产品评审；原合同明确无owner阻塞不算通过，禁止虚构执行任务。余直接错owner/pageRef及E/S仍可局部推进。

原前置：C1，两个实际 task scope、独立本地网页title/URL/DOM；无真实 task 与过期tab用例。
原步骤：1. 在尚未接受、无执行 Run 的草案确认稿点击合法本地原型网页链接，使用现有获准项目 scope 打开原浏览器；核真实项目/页面 owner、URL/title/DOM、Work/Run 及 AgentTask 数量。
2. 若生产现有项目 scope 不能提供可证 owner/授权，保留阻塞现场、说明接线待评审，不虚构执行 Task/Run 或夺用其他任务浏览器；另在已有合法实际 task 的 Work 打开网页链接。
3. 切换Work/任务分别打开同名URL与页，关闭后重开。
4. 用已失效或他工作page ref尝试定位。
原预期：草案中合法链接可由受准项目 scope 在原工作区打开，查看不触发执行；现有权限/owner 无法证明时明确阻塞并记录接线待评审，不把缺能力写成通过，更不虚构 AgentTask/Run 或借他人浏览器。实际任务链接仍按原生浏览器/标签及真实项目/任务归属，错页/失效拒绝；不许诺同项目Cookie自动隔离。

实际剩余：原项目独立无task owner正向接线须评审，不能捏造Task/借用浏览器；直接跨owner/失效page ref判据及完整S仍缺。

可复用本地入口：
- `R/DEV14a-E-B/B035-driver.mjs` (driver-source, exists=true) SHA256 `08211cb53786c5b57b6358e6f62804ec61b454c56f9907878259e8159e59288e`
- `R/DEV14a-E-B/B035-expired-targeted-driver.mjs` (driver-source, exists=true) SHA256 `e64185804784719582ce40db489f3209d27d0937552678cf69df834410bad0e1`
- `R/DEV14a-E-B/coverage.json` (existing-evidence, exists=true) SHA256 `2886d2f64d1781b72bd440a356805f959432411115a4b297264bfb7e48ef29cb`


## 所有173条（原实际缺项，不减合同）

未附具体执行脚本的行仅引用原证；不得把证据文件存在误认作可直接执行的真原生路径。完整原前置/步骤/预期、原实际、原证及入口检查见同目录JSON。

| ID | 原要求层级 | 原状态 | 筛选归类 | 原账实际缺项 | 原证入口（相对联合账） |
|---|---|---|---|---|---|
| M17-A015 | U/I/E | 部分 | P0_LOCAL_APP | 本地U/I通过，E未执行。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A079 | I/E | 部分 | P0_LOCAL_APP | App 真实启动配置/旧普通外部合法既有入口未实际点击或连接；E缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B015 | U/I/E | 部分 | P0_LOCAL_APP | E：真实取消、双窗口旧保存、受控失败并检视原状态（故障层区分）。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在] |
| M18-B018 | U/I/E | 部分 | P0_LOCAL_APP | E：两窗口真实操作及提示；真实权限授权撤销需要正式本机授权环境。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在] |
| M18-B032 | U/I/E | 部分 | P0_LOCAL_APP | 拖放、原合同剩余菜单/某组收起还原；不提前计整例。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-E-B/DEV12-E-B-coverage.json [存在] |
| M18-B033 | I/E | 部分 | P0_LOCAL_APP | 不同实际 worktree/原Task按钮真实E完整链。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11a-app-1/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B034 | U/I/E | 部分 | P0_LOCAL_APP | 历史原完整 diff/附件/原链接权限撤回与实际动作；保留驱动/工具事件记录。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-E-B/DEV12-E-B-coverage.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14a-E-root/B034-history-final/result.json [存在] |
| M17-A081 | I/E/S | 部分 | P1_LOCAL_APP_SYSTEM | 真实 App 文件按钮/面板与真实 native lease/撤权 S/E。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A082 | I/E/S | 部分 | P1_LOCAL_APP_SYSTEM | loopback 浏览器/原面板、真实 Work 工具链、PTY/PID/隔离退出 E/S 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B052 | U/I/E/S | 部分 | P1_LOCAL_APP_SYSTEM | 进程崩溃切点为私有 SQLite 接缝模拟；真实App异常/移目录重启及S未执行。 | 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M17-A063 | I/S | 部分 | P1_LOCAL_HOST_CONDITIONAL | 真实两个隔离App host业务owner/liveness、原生进程/组不误收口和S尚未执行。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A087 | U/I/S | 部分 | P1_LOCAL_HOST_CONDITIONAL | 真实stage-only及OS进程强制中断/重启S、新版合法作者native和真实手动继续未执行。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A083 | I/E/S | 部分 | P2_REAL_OLD_BUILD_CONDITIONAL | 新/旧实际打包App双进程真实迁移和真实native/S/E，旧实际用户DB未使用，合成生产形状非用户真实备份。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B063 | I/E/S | 部分 | P2_REAL_OLD_BUILD_CONDITIONAL | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；旧正式应用/旧客户端完整保护、用户实际旧库备份、真实 App 重开未验；历史跨lane同ms精确先后只有迁移标识，不宣称能恢复不可证的真实先后。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M18-B068 | U/I/E/S | 部分 | P2_REAL_OLD_BUILD_CONDITIONAL | 同一当前冻结版本内的实际旧/新元数据fixture (非两真实app builds)，未做真实旧九岗引迁、完整App安装/升级/系统S；package先安装不声称跨组件安装事务都已核。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M17-A014 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | U/本地 I 通过；真实有权界面撤回与打包 App 复开（E）未执行。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A016 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 本地U/I通过，E与真实native未执行。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A017 | I/E/S | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 本地数据库和 IPC 边界证明为部分；真实 E 正常重开清 UI 缓存和 S 外来源／实时授权撤回缺。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A080 | I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 真实 UI 群四块/任务详情/切换、真实角色和实际截图/原生样本 E 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B006 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | C4/E：实际本机 Profile/model/effort 及真实非官方完整包、不可用方法正反预检；真实加载和授权不得从 synthetic 推定。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在] |
| M18-B016 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | E 候选具体成员及历史启动配置。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在] |
| M18-B022 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 真实唯一受理/Run 和实际后续。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在] |
| M18-B023 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 真实运行准入、未知和交互完整层。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在] |
| M18-B024 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 真正原生受理后的撤销/停止及安全收尾、实际系统权限/E待，局部合成接受证明不以测试代真实启动。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在] |
| M18-B031 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 已有合法 browser owner 的真实末标签、与 Bot 活动并行及其它真实业务状态。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11a-app-1/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-app-2/result.json [存在] |
| M18-B067 | U/I/E | 部分 | P2_QUALIFICATION_OR_STATE_CONDITIONAL | 真实不同模型/实际E，原始正式临场错误角色资格和动态门（另见B069/073业务红）未完成；不把关系配置当自主调度。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M17-A025 | U/I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 实际系统ACL和真实Profile/model/revision撤权缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A033 | U/I/E/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | S只读/合法scratch与真实同SHA测试、E未做。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A039 | I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 正式Bot Git完整谱系集成、冲突、S与真实授权仍缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A047 | I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 低层注册worktree清理通过；缺正式Work-aware真实活owner、准许/unknown和系统资源排空的清理端到端。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A053 | I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 实际同仓Git metadata创建锁通过；真实原生工作重叠/正式Bot集成操作锁及S缺。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A055 | U/I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；实际原生 pre-run 失败/物理无作用和全部预算样例/S 未重新验证。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M17-A060 | I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本轮仅数据库 reopen/迁移与原键，不等于真实宿主崩溃恢复、物理 owner 或已发 unknown 重测。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M17-A061 | I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | F4四真实crash窗口中的真实终止、实际Git集成及物理/系统安全S未测。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A071 | U/I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 真 native 有效ID/旧缓存/项目同名 namespace trace S 缺，非真实全链。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A107 | U/I/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 真实独立native作者/QA环境、自身validator与真实原生沙箱安装及正负控制S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B036 | I/E/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 真实原生 Bot 活动并行时的终端、真实系统快捷键及其它 S 条件；新版受影响项复验。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11a-app-1/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-app-2/result.json [存在] |
| M18-B045 | I/E/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 没有真实App正常退出/实际重开/调度周期、完成项不重开及普通独立O1实际运行；本轮runner退出不是业务S。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在] |
| M18-B046 | I/E/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；未终止/重开实际 App，真实物理组排空及其它待审 Work 全场景未验。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M18-B062 | U/I/E/S | 部分 | LOCAL_HOST_PARTIAL_ONLY | 没有真实原生P1具体ACL只允许路径/外部写和真正撤权后新动作或日常历史；业务scope防护不冒作原生权限强制，E/S。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-codex-readonly/evidence/result.json [存在] |
| M17-A001 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；尚未在真实 App 执行原普通自然语言委派、原导航及旧记录视图。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A004 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 正式受理后原 Task 的实际运行所有权、群/Task同源导航和实际执行回执缺。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A006 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；本次没有重做 DEV08/DEV11 已执行的完整重大变更与返工验。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV09-rework-fixed/vitest.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A007 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 多标签不赋权的完整场景、真实 attempt 的 Profile/model/scope、各必要能力撤销实效及用户 UI 待验证。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A008 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 仅本地 U/I 合同通过；真实授权/预检与 App E 展示未验证。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A009 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 两 Work 的真实 actual attempts/native 选择、历史原会话与真实 App 展示缺。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A010 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 双真实 native Work、另一项目活跃/真实 App 焦点、原生消息/attempt归属未验。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A019 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 结构/U和本地 I 通过；真实原生组执行/汇合、App E 不计。夹具初红只由排序/活投影误判，另存原件。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A022 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 本地实际服务图、证据I层通过，实际native队列及E未验。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A028 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实原Task/Native准确Git SHA及补证运行未验。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A040 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 同一图独立Z、实际运行Y、真实Git/native和S/E仍缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A042 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实现行项目业务原oracle、完整真实作者/独立审核、当前产物及合同规定 E。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-root-final-target/vitest.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/timeline-exact-replay/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-raw-green/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在] |
| M17-A045 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实M14 queued_for_parent回执消费、真实后代进程/排空、当前Git与28AC、E/S缺；生产BotWorkControl尚不装真实verifyDelivery authority。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A048 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；实际活动峰值、完整真实成员模型/配置及 S 仍欠。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M17-A050 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；真实 O 物理进程、等价路径及完整 S 组合未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M17-A051 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；真实 native/系统活动及同轮另外 Bot 请求的完整组合未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A052 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实本轮PTY、长写后代/实际退出与原生资源硬证明/E/S未运行。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A054 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；F3 完整实际 A/B/另一W及原模型返工未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M17-A056 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；真实 UI 取消、独立 native 后代/实际 stopping 及系统不误停未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A057 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 无真实正式build多Work/≥60s原生长队列、混合真实review/rework/实际系统负荷最终对账/E/S。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A058 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实打包App正常退出，协调器真实周期和UI/Native原唤醒E/S未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A059 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | D22-S1要求真实精确私有宿主故障窗口SIGKILL/原生Y与复验；本地三态证不能记E/S或全例PASS。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A064 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；正式隔离 App 重开、两个 Work 显式继续/取消的全链未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A065 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 原DEV09默认为普通duplicate而不标待核的红关闭；真实模型实际供应商usage/线程累计、AppE缺。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在] |
| M17-A066 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 本地次数型和硬金额拒的U/I通过；真实provider资格/真实App E、支持硬金额正向未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A068 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | F8真实批准客户端/供应商限额停止、原 native 请求/真实部分输出、App反馈 E 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A075 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真 driver 的 ACL/在途 broker 拒绝/历史重开 E/S、独立W运行隔离与真实权限撤回（此例是同W另一子）缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A076 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 实际原生模型/effort/身份和业务审核 E 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A084 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；正式真实经理/产品/下游的准备→接受同 Work 逻辑根全链、多 Work/项目、全部必要模板及真实会话接力未验。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A085 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；未执行所有类型/错模板/错身份/旧 V1 PASS/current binding 实际 ACL、独立 Work 全流程。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A086 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；实际系统 ACL、真实各 driver 读写及真实撤权/其它 Work/Git 完整组合未验；不能以 hash/路径作为 ACL。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A092 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实长轮原生压缩、真实权限/effect/S/E及实际重复通知代理链缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A093 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实native压缩/同binding合同h2、App重启手动继续、真实恢复配置回执E/S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A096 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真E与所有事实/实际原生专业消费、等价显式去重完整再验；已知A099/A102关联质量合同红。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A097 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实负责人自然计划及正式 Host/native E 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A099 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 原DEV09缺全部cases/product coverage仍reserve正式QA的红已在更早前置拒关闭；真实六岗原生专业、真实 App、独立完整AC、E/S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在] |
| M17-A102 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | DEV09重标错误 gate NOT_REQUIRED红关闭；真普通/新功能业务专业模型、真实授权E缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在] |
| M17-A104 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 原DEV09当前安全全读但缺合法hash-only正向路径现本地已证。真实native文件工具读取、实际角色旧摘要、App E/S缺，不承诺真正native兼容。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在] |
| M17-A105 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实原生接收者把当前业务原证实际消费到当前产物/质量门、真实 App 和原生调用/通知恢复。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-root-final-target/vitest.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/timeline-exact-replay/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-raw-green/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在] |
| M17-A106 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实合法独立原生Work、自主调度、相关依赖/真实权限及E；不试探被拒任务。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-root-final-target/vitest.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json [存在] |
| M18-B001 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | E：真实全局/项目导航与原 O1 自然语言委派/会话列表；原生模型需本人实际可授权输入。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在] |
| M18-B007 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | C4/E：真实模型 offering 与 effort、方法实际授权/有效驱动/冲突及本机选择；UI 全包版本细查。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在] |
| M18-B010 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 跨项目复制 E 与实际 AI 草稿。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在] |
| M18-B011 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 实际两不同同模板成员原任务、会话及真实在途额度不混，不能用未启动的UI占用空或受控线路替正式I。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14a-E-B/coverage.json [存在] |
| M18-B013 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | B 正在真实 native 工作时不误停、当前实际权限撤回及新派发、原生确认窗真实打包 E；UI confirm 是 jsdom 替身。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在] |
| M18-B019 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 旧实际 M14 native 会话/turn/binding/尝试在真实持续运行中的升级、实际撤权和新模型仍 E，合成 persisted identities 不算真实执行。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在] |
| M18-B020 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实原生普通问答和 Work 负责人接续，相关 E。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B025 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 正式I/E中I部分：真实原任务入口动作、侧栏与真实native会话/权限、实际继续与用户交互由E核；本组未打开真实App。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在] |
| M18-B027 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 未执行真实模型、实际独立原生任务/全功能四页签真实App与视觉。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M18-B028 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实 native 回合和操作、真实App路由跨页/权限、系统交互未证。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M18-B029 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | M14数据为合成；真实模型返工/历史完整性、实际App未证。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M18-B030 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 原生身份/turn为明确合成，实际 AgentTaskService 未安装驱动；真实模型和普通问题仍缺原生产运行渠道，不能算E。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M18-B039 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实 App 以及真实私有Socket认证/原生工具成功调用不是本轮；无账号/外网。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B040 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实测试环境/权限/上游预算与故障classification及无重复作用证明、实际auto retry未证；当前UI不消费结果详情，服务unknown不当结果特定UI绿，E/model待。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在] |
| M18-B041 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；真实 UI/多成员实际活动/工作列表未验。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M18-B042 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。；本次未运行打包 App，E 真实页面和用户操作未执行。；正式 A/B 待审/返工与取消 W3 的 UI/真实模型全流程未重做。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json [存在] |
| M18-B044 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 配置/供应商 authority 合成或缺失，实际 provider费用/上级预算/native结果和真实App预检全过程未验证。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在] |
| M18-B047 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实模型来源提炼、实际获准条目后续原生读取与使用、正式E。 | 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B049 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 使用明确合成的来源/负责人人为权威；实际M14会话消费、真实负责人授权、自动提炼/消费待E。 | 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/DEV09-B-retest-coverage.json [存在] |
| M18-B050 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实新重要敏感语义自动分类/模型抛出候选/实权 vs synthetic actor、真实原生 C3及E待；不使用真实凭据。 | 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在] |
| M18-B051 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 未证明旧真正native Work消费及新native注入；合成actor/历史引用不能代真实模型/旧会话。E待。 | 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在] |
| M18-B053 | I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 实际旧native Work注入/真实权限实时撤回、各driver受限进程和原任务/终端系统层未证；不称已发外部内容擦除，真实E/S仍需。 | 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在] |
| M18-B061 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实已发原生工作丢权限 pause/needs-user/修复重新核验完整业务、App相关UI和实际原生恢复待验。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M18-B064 | I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；正式实际 Skills 目录选择/移除与 M13 host-only local bridge 在本组环境受阻，完整 App 与外部触发状态未验。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M18-B070 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 首备真实配置和原生验证/会话Skill消费、公认App UI及真实E待。B066已有结果，本轮不重复计。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在]; 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M18-B072 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；准确 Markdown/原型点击、原窗口/工作区、跨项目实际 ACL及历史链接和所有角色真实写读未验。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M18-B074 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 第四adapter只结构性测试，不证明实际已注册真实第四driver兼容；三真实driver/profile法人能力、真实模型/配置漂移/真实App，UI读取/原结果赤字另B071/080。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M18-B075 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | B058/B073缺整个cases/coverage、B069 design-report依赖缺口为真实认证红；本例所有真实native/E未完；不把正确路径绿略过负例。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B078 | U/I/E | 部分 | LOCAL_APP_PARTIAL_ONLY | 真实负例原始复现、越范围接口影响、真实严格旧工作/归档恢复/native ACL、独立actual QA/native E未验；受控合成change与独立review proof。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B080 | U/I/E/S | 部分 | LOCAL_APP_PARTIAL_ONLY | 实际真实模型/硬ACL、完整真实材料及自然原生压缩/独立实测、全部 E/S。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-root-final-target/vitest.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/timeline-exact-replay/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-raw-green/vitest.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在] |
| M17-A021 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 真实合格原生前后两票写入及逐路径 ACL／实际编排全I；无自动合并、未动开发repo。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在]; 证据/M17-M18_DEV16_20261208/DEV16-A-integration-exact/formal-dev16-dev16a-integration-results.json [存在] |
| M17-A032 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 实际原生review transport unknown且真实proof未验证。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A036 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 须实际合格 Native 负责人自动按原合同安全重试、真实已发行未知和原排空/继续的全部原 I/E。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-root-final-target/vitest.json [存在]; 证据/M17-M18_DEV13_20261208/DEV13-A-final-formal/formal-dev13-dev14-a-final-results.json [存在] |
| M17-A038 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 同正式运行真实 Native 作者/独立复核及后票实际接力的完整 I；当前仅真实Git、SQLite、M14原边界与受控语义。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在]; 证据/M17-M18_DEV16_20261208/DEV16-A-integration-exact/formal-dev16-dev16a-integration-results.json [存在] |
| M17-A043 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 原F2/D22相同结构中等项目全28 AC的正式实际运行、真实作者/独审/最终测试专业语义与native。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV15_20261208/DEV15-final-targeted/vitest.json [存在]; 证据/M17-M18_DEV16_20261208/DEV16-A-integration-exact/formal-dev16-dev16a-integration-results.json [存在]; 证据/M17-M18_DEV16_20261208/DEV16a-final-check/vitest.json [存在] |
| M17-A067 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | F8实际 provider 原用量和真实并行 native 样本不可核；本地事务实际、双连接但非两排他 OS 进程，测试估算不是默认/硬费用。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A073 | U/I | 部分 | PURE_UI_NATIVE_REQUIRED | 同 nativeId 关闭再开、原投影缺失/重新投影准确旧冻结包、真实读取未执行；不能计完整 U/I。 | 证据/M17-M18_DEV07_20261207/initial/A/formal-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A034 | U/I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 之前4 FAIL正式部分；本次补有限一次本人授权行为绿。真实本人/真实专业native、负责人汇报、其它Work同时活跃及App E 未证；未缩减用例。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-A-regression/formal-dev11-a-replay.json [存在] |
| M17-A035 | U/I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 四FAIL后真正有界新处置及Native/E欠缺，不能把第四PASS对照当整例。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A046 | I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 真实负责人交付复盘/用户反馈完整流程和独立外部授权界面、E缺。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A069 | U/I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 实际本人决策/端到端 App、旧 unknown 的真实安全清收和重预检供应商缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B003 | U/I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 真实已授权草稿模型及取消/采用。 | 证据/M17-M18_DEV07_20261207/initial/B/coverage-final.json [存在]; 证据/M17-M18_DEV07_20261207/retest/B/retests-coverage.json [存在]; 证据/M17-M18_DEV07_20261207/retest/DEV07-app-4/result.json [存在] |
| M18-B043 | U/I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 实际provider上级额度、真实账单、部分成果和needs-user明确范围/增额/停止全流程未跑；独立成员实际准备不是完整已运行Work，真实E。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在] |
| M18-B065 | I/E | 部分 | REAL_USER_OR_AUTH_REQUIRED | 真实负责人交付消息/团队当前独验Git集成/真实App打开报告、后续反馈另开修订及独立发布授权E未验；没有外部发布动作。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B035 | I/E/S | 部分 | PRODUCT_REVIEW_PENDING | 原项目独立无task owner正向接线须评审，不能捏造Task/借用浏览器；直接跨owner/失效page ref判据及完整S仍缺。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11a-app-1/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14a-E-B/coverage.json [存在] |
| M17-A018 | I/E | 阻塞 | LEDGER_BLOCKED | F1/F2 ≥3原生独立负责人样本实测缺；无真实模型/真实 Native，不能计语言规划/效果。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A027 | I/S | 阻塞 | LEDGER_BLOCKED | 两真实执行器、实际Git authority/native tool evidence与S均未具备。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A041 | I/S | 阻塞 | LEDGER_BLOCKED | 真实S/精确只读执行者/Native tool evidence不可核。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A002 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 正式真实负责人普通问答/产品准备及原模型档位/实际权限、真实E。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M17-A003 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | App 原生确认后的实际首 Task 执行、真实计划预检/权限、自然委派、群侧栏投影及避免重复询问未验证。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A005 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 纯概要问答真实流、获准真实文件工作和方法、自测及授权证据未执行。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在] |
| M17-A011 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 无生产安装的真实qualified supplier；真实profile/model/方法加载、系统硬只读和硬金额正向E/S待验。 | 证据/M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A023 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；真实负责人工具自然调用、完整冻结 Profile/审核/权限以及异来源原 UI 的全正式序列未验。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A026 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实Native直接交接/自然对话与整个Host执行E缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A029 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实Native/完整实际自动独审与官方、手工两链E缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A030 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实安全撤权、Native/S和实际App E缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A031 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实独立受准 A/B 模型的实际写、专业 FAIL、同原生会话返工和独立复审、E。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M17-A037 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 同一正式Work整套Git基线及真实作者Native/E/S缺。 | 证据/M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.json [存在] |
| M17-A044 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | F2真实中等项目、全部28AC两次独立和真实作者/Native、S/E均缺。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A049 | I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；正式两个实际同模型不同实例、独立真实 worktree 的真实 PID/native 活跃重叠和 S 未验。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在] |
| M17-A062 | I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实可读原生history、实际thread/binding探测与新旧宿主/PID、真实Native恢复S缺。 | 证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json [存在] |
| M17-A070 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实 Driver 许可、加载、实际使用/附属/原始相关工具与原生 session E/S 缺；仅文件送达不可认 R32。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A072 | I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实每驱动强制 ACL/S 及合法 scratch、同场正负控制缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A074 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实 native 规则装载/条件方法选择/获准工具，裸cwd Registry 反证和真实 E/S 仍须独立。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M17-A077 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 六岗真实共同业务 E/S、F2 28AC及所有独立原生专业结果未执行。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A078 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实自行配置页面、两独立专业模型工作/实际证据、真实只读执行及交付 E 缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A088 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实原生三driver系统/开发者通道、真实RoleContextReceipt及E/S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A089 | I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 两批准Codex目标每种真实手动及自主同轮自动压缩、原生工具/真实权限证据S全缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A090 | U/I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | Opus/Flash 实际 SDK 原生授权/手动与同轮自主压缩以及真实S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A091 | U/I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | AGY三项真实原生证据、实际模型S均缺；stdio仅adapter协议。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A095 | U/I/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实各模型/Profile/CLI/SDK/权限版本匹配、实际配置漂移重设和真S证据；当前仅schema/受控adapter及缺证拒绝。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在] |
| M17-A098 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真主架实验和正式原生作者/独架/QA执行、S/E缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A100 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真正原QA/研发、实际授权独立专业会话、真实业务修复回归及真实交付S/E缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A101 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实App ON、真实QA/原独架同版本审核及完整复验/交付E/S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M17-A103 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。；本次未启动打包 App；真实原型/页面/用户操作 E 未执行。；三实际批准 driver 的原生权限强制、合法只读/写自身草稿、真实 ACL 拒绝与实际撤权及系统取证未验，不能宣称权限通过。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-codex-readonly/evidence/result.json [存在] |
| M17-A108 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | B21既有U/I不重做问题；真实App/native容量及两类等条件同质量对照、完整计量E/S缺。 | 证据/M17-M18_DEV11_20261208/DEV09-A-next/formal-dev09-a-next-results.json [存在] |
| M18-B021 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实研发经理/产品经理的澄清、自然委托准备并交接，真实E。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-app-2/result.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B026 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 无真实L自然生成计划（fixture手写）、真实native调度/模型专业协作、实际工具和权限；合成actor/authority/proofs仅宿主合同。E待。 | 证据/M17-M18_DEV07_20261207/retest/B/B020-B030-coverage.json [存在]; 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B020-B030-retest.json [存在] |
| M18-B037 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | native/模型/证据为合成权威；自动派B真实scheduler、独立模型会话和真实交付E未证。 | 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在] |
| M18-B038 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实原作者/评审模型、完整集成与实际E。 | 证据/M17-M18_DEV08_20261208/DEV09-rework-fixed/vitest.json [存在]; 证据/M17-M18_DEV09_20261208/DEV09-B-formal/evidence/B031-B046-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在] |
| M18-B048 | I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实原生各自新工作实际读取/注入entryId/digest及进程ACL/日志/外部模型隔离未证；本组synthetic actor授权callback、非真正系统进程或C3原生。需要E/S。 | 证据/M17-M18_DEV08_20261208/DEV08-B-formal/evidence/B047-B053-coverage.json [存在] |
| M18-B054 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 未真实群经理首次沟通、产品准备自动委派、真实原生模型/完整必要方法消费、内部自然接力及真实最终汇报；不是E。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B055 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 首备模型实际 offering/权限/独立原生调用，产品真实澄清/原型、主架真实调研实验/interface和原件复核未验。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B056 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 具体真实模型write、自测、真实独立工作树和Git commit authority 未证；本地文件合成、Git proof合成，非实际原生写入/并行/主分支；未验证实际合并与代码研发。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B057 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 两个真实工程/规格负例实际源码/PRD/原生独立阅读、自测、实测方法及 reviewer 未改作者原件未E证明；证据与Git由明确合成权威提供。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B058 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实模型生成用例、真实独立研发/QA实际执行及原native证据，跨 Work 复用仍需精确已审且适用证据。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在] |
| M18-B060 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 原生真实加载/实际必要附属访问使用、真实工作树按原projectId、原nativeId恢复私有投影、无授权脚本执行/实际ACL仍待E/S。未运行脚本或真实native。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M18-B069 | I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真正业务角色与真实研发/独立测试/自动调度，系统相关层。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在] |
| M18-B071 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 三实际驱动精确 Profile/model/effort、同轮自主压缩、真实角色及方法保续、原生实际硬 ACL、E/S。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-B-replay/evidence/DEV12-B-replay-coverage.json [存在]; 证据/M17-M18_DEV12_20261208/DEV12-native-loopback/vitest.json [存在]; 证据/M17-M18_DEV14_20261208/DEV14-A-final-replay/r32-exact-root/vitest.json [存在] |
| M18-B073 | U/I/E/S | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 真实模型生成用例、真实独立研发/QA实际执行及原native证据，跨 Work 复用仍需精确已审且适用证据。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV10-B-replay/evidence/DEV10-B-replay-coverage.json [存在]; 证据/M17-M18_DEV11_20261208/DEV11-B-replay/evidence/DEV11-B-replay-coverage.json [存在] |
| M18-B076 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 实际原QA缺陷复现、责任研发原生修改与有界Git差异/作者自测/原QA复测由真实模型权限待E；测试host gate凭明确合成proof，不把local oracle当native业务链。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B077 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 实际原生ON角色链尚未执行、合资格真实reviewer/QA/Git ACL及真实App均未E；不把合成E0或旧OFF冒作通过。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |
| M18-B079 | U/I/E | 部分 | NATIVE_OR_PROFESSIONAL_REQUIRED | 内容/官种真实独立模型角色会话和实际权限/发布及UI真实创建完整流程未E；实际测试用合成普通事实、单独私有DB，不宣称native自主计划或跨项目实际工作。 | 证据/M17-M18_DEV11_20261208/DEV09-B-next/evidence/B054-B080-coverage.json [存在] |

P0/P1优先建议不是正式通过结论：实际pack/version、合法身份和物理来源、目标UI动作、独立真实S仍要逐原步骤取证。选择的A087补验只覆盖原未证的stage-only物理断点，其他原层级单列。
