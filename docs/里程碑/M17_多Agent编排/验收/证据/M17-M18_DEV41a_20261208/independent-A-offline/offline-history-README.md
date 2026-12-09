# DEV40b 同原已交付 Work 独立离线页面补验（M18-B029/B038）

## 范围与冻结身份

继续使用已经完成真实 `FAIL → 同原任务返工V2 → PASS → delivered` 的独立合成书架 Work，**不再调用任何模型**。原证据仍为 `evidence-whitelist.json`（30文件 SHA f4935ccca8a611ecdcdf17d9df7cdd20083dd23dcbcbc88e264593d6ca0efb3d），原 `driver.mjs` exit1 和37条独立后验只读核验原样不改。准确同物理 `userData=/private/tmp/willyou-dev36a-project-audit-cVyknf/actual/isolated-app-data`、`HOME=.../isolated-home`，不用DB副本、无迁移或日常配置；原 Work `5167604a-07e0-4582-9339-a0bdb5eda763`、Run `55ef7e4c-574b-44f5-b6d9-63f817db8388`、冻结计划 `ad025f06-78f1-4ae3-832f-c693f586f1fe`、群 `af57c95f-ecc9-4a6f-9f9e-c7ad0cbd70fd`，真实同 DEV40b manifest `55a4311f351d73d775e3d05852a847c2c0083db6f4e2950f27ebc7a391a42d6d`、asar `08729a3b0d56591aa97b6e180ddbe61ca8e39926ec728d7002d7e4595ddd6134`、exe `bd06361deb4ef0d0c8c9daa6da4ddcd86d15c1e5b4d601c94403eb9dd9dd2a5f`。原4实际actor、5尝试+原12回合/占用/预算安全终结。只绑定原独立已释放本机54905端口，HTTP任何请求本机403拒绝且冻结输入，代理无外部forward实现；App父进程环境密钥全清、拒外部proxy、原公开合成safeStorage夹具仅允许原公开token/cipher，不接触真实Key且关闭时恢复。真实 CDP 输入严格绑本轮App PID/出生、真实target URL和控制点可交互/无遮挡，不直接改 DOM/store/RPC代替被验收操作；只读生产RPC单列观察。没有Native下拉或系统输入授权可用，本次不点击/键入/改选 native <select>。

保护前后17组 scoped current Work 实际rows（庞大agent item payload在SQLite内仅取长度+SHA3；不导出原数据）、原旧11组原业务、实际5原合成artifact hash与原物理workspace、当前/历史资格和Profile identity、仅合成project marker；前置摘要 `a92f08360e5f11fde415ed413807eb5c007f0016e88f140cdb91bb530ff325e0`，首轮与复验各次正常收尾后都独立实际等值，0新任务/尝试/Run/Work/Provider请求。新模型支出为0。原实际179HTTP历史不重发。

## 原失败、驱动前置修复与复验

- 本轮早期纯离线 `--plan` 自查：初始 SQL 错用了 `bot_admissions.result_revision`（原错误日志与源 `offline-history-driver.preflight-red.mjs`），第二版投影 raw synthetic agent payload超过SQLite CLI缓冲，改为数据库内长度/SHA3摘要（保留前版本及安全error metadata，不归档原body），3条 CDP字符串转义语法初错（原source/checker JSON均保留），修正至18 literal/0错误、Node检查绿。无 App 或供应商请求发生于这些前置。所有实际运行driver及原红不可覆盖。
- 第一次真实离线 App：`offline-history-driver.mjs` SHA `f9bf70d568497d988c6124f8b2a8ab4d5cd6ca64c2edc41aae18e10f04fe2b61`，`offline-history-actual/result.json` SHA `89f8cd7cb09573c5582ee021ff2d1de2a2f40ddcdf6f293354d2f33ab776869c`。实际App已启动但**在任何真实页面输入或业务只读RPC前**，`mainEvaluate` label含空格被真实冻结harness `/^[a-z0-9-]{1,64}$/`拒绝。原正常退出label也含空格，等待45s未取得正常exit回执，原harness own fallback完成，不计正常退出。初始真实driverPID67467和App67525清场；独立OS核两PID及同包helper无残留、54905监听释放、实际WAL/SHM无；0输入/0deny/0外发；before/after原物理业务摘要完全一致。原红保留，未重复业务/供应商。
- 获协调者明确一次同原业务离线复验授权后，只修六个私有inspection label为空格→连字符、独立new-output守卫与静态正6/负5检查；原生产harness不改，18 literal CDP检查通过，Node检查通过。后继 `offline-history-driver.v2.mjs` SHA `ab339bd56cfbd6a0e073b9450c0ec544e12a6ebfaba029fe23be36fc2ff17427`，`offline-history-preflight.v2.json` SHA `28f936b848444e5af080c8d0ce41653b8cd6d4827f081f87cdbe97e89156d60d`。准确 App PID75265 与 target `22022A550BBF8CC901913C00DD5F418F` 绑定。真实执行 06:51:12–06:53:55 UTC左右，4观察通过、5真实驱动动作定位失败、1 native历史动作受阻；exit1保留（App本身实际正常退出0，非业务失败）。

## 实际只读与真实页面分层

| 子项 | 实际结果 |
|---|---|
| 真实 production 只读 API （不是页面历史选择动作） | **通过。** artifactHistory精确同原2版本，V1 `f1163e71…` noncurrent，V2 `e49153cb…` current；V1 artifactQuality=STALE，validation/gates空且精确历史FAIL `17afa27f-1ca3-40f8-b388-a0c6d512e58a`；V2当前PASS精确 `88df475b-5d7c-48ca-8091-af5b7eb4bee1`。原reviewer两次 attemptOutcomes 分别保留对应FAIL/PASS，真实deliveryReadiness当前V2允许、旧V1不冒当前。既有原host seq250下游旧审核 `BLOCKED` 的事实仍可经`postclose-contract-review.json`独立核，非本次实际打开旧版UI。|
| 当前成果与成员真实页面 | **通过。** 点击实际原群成果/成员页签，真实已交付徽标、原负责人交付与安全收尾文字；4实际成员 DOM均“无已登记占用”，原截图 `01`/`02`（02截图可见冻团队R2，全部成员占用DOM实际记录在result）。|
| 当前任务列表与单次/双次区分 | **通过。** 真实任务页3个节点，作者 `shelf-card` 与独立reviewer `shelf-review`均当前2/共2/业务返工；材料员`shelf-facts`当前1/共1，真实点击无历史选择器。原实际列表DOM保存在result step3，截图03和failure-5。|
| 当前作者与reviewer的原详情 | **部分+原步骤红保留。** 实际进入两节点当前Attempt2。真实 read-only观察已通过原 heading/Task/key/Run/Turn、冻结member/合同、交接→会话→成果顺序、实际timeline条数、真实旧option存在等断言，后续欲在极长实际会话底打开本次成果summary时目标存在但500px实际wheel × 22秒未稳定到达，保留原step4/6失败。截图failure-5真实作者当前2、原Task`2d04e604…`、原key、冻结实例V2/模板V1和交接；failure-7真实reviewer原Task`24bc180a…`、当前V2源digest及4520B精确交接、真实当前读取receipt；failure-9真实reviewer本次原会话工具原PASS证及新原Turn。未冒完整task detail/旧尝试切换。|
| 当前V2成果页及只读原件入口 | **页面按钮、V2正文内联及精确质量通过；完整外置原件视图未证。** 页面真实选中 `shelf-card-doc` 当前2，实际DOM见正确7件与精确完整digest和实际当前PASS receipt，真实native成果版本控件含旧V1历史option未调用。实际点击“打开成果 V2 原件（只读）”出现正确只读摘要的 `v0002.md` 面板，截图05仍为读取loading；未等正文加载，不能计物理预览完毕。原物理V2 bytes/hash另有原独立只读真证。|
| 当前两原会话搜索 / 真实M14入口 | **原step5/7/9 driver red**，欲滚回任务行/原M14入口时长页面真wheel不足以稳定布局，结果停在真实控制可达性前，未输入搜索字词、未打开原M14独立页；不称实际搜索失败或产品按钮缺失，归驱动长页面定位不足。|
| 原B029/B038 历史选择与分页 | **受阻/未执行**，DOM为真正native `<select>`，没有本轮合法准确前台选择器操作，按原守卫不模拟value/change或通用CDP键来绕过；真实只读RPC不替代旧UI动作。原实际每attempt items 32/24、57/57（资料28），冻结生产100/page，原真实数据无>100的旧尝试分页条件，未为此造新模型/伪造历史。|

五个红均真实定位记录：当前作者/审核员成果summary（找到控制但delta500远在viewport外）、两个各自搜索组（第一页原row未稳定可点，其中作者最后已出现但未达连续稳定）、原M14入口（找到真实按钮但未到viewport）；保留 `offline-history-actual-v2/result.json` 和 `run.v2.log` 的原断言。任务详情截图实际显示原本很长的工具/合成回执预览导致距离过大；是driver的22s小步滚动覆盖限制，未证产品本身不能正常滚动或历史按钮丢失，不以超时放宽原用例。后续若另有授权可优先复用已核真实的同一原数据、先在短页面抓精确当前详情，使用当前目标几何/正确滚动容器的大步实际滚轮（仍真实CDP且守卫），或在具备合法native选择器前置后单独补旧历史；不得当作本次已完成。当前按协调者新批量验收策略停止，不再启动App。

## 正式原范围与缺项

- **B038 U/I/E**：原真实业务首次FAIL→同原作者新Attempt→同原reviewer真实V2 PASS→必要门且原交付、旧下游实际BLOCKED和旧原件持久已证；本次通过真实只读API补原质量/历史分层以及实际当前成果/交付页面，仍缺正式第3步“打开旧版结论和相关下游证据”的真实历史选择/呈现（旧V1/原FAIL UI未打开、已过期下游的历史页面未实际查看），V2原件面板只入口态无完成加载，不以读RPC或底层数据取代真实UI。建议仍记部分，由协调者按已证集合决定。
- **B029 U/I/E**：真实作者/审核员双尝试1/2、默认当前2、实例/模板冻结差、当前精确交接、原真实会话内容部分与原Task身份，材料单次无历史选择器已实证；仍缺原step1实际切旧，step2旧长会话实际定位/搜索/旧原件打开和足够长旧回合分页，step3从旧切回新、比较页面原历史与当前结论。真实旧业务I层由原37后验及真实read-only API补强，但不能替代剩余E。原driver红与native缺项保持。
- **A031 I/E**：同原业务已真实完成，真实只读API本次另确认两原尝试与旧证据/当前交付分层。无新的整例计数由执行者填写。B027、B079等仅引用本次真实交付/成员和当前页签部分，未执行其其它原合同。

## 清场与证据

离线复验 App PID75265真实正常exit0，无renderer错误；当前driver75016/本机deny完全退出，独立OS核3精确端口54905/53858/53855均none，原App及其同包helpers无残留，SQLite WAL/SHM无。原公开夹具恢复，0本机deny请求、0外发、0新任务/动作。原17+旧11物理摘要 `a92f0836…` 精确before=after；原artifact5仍精确，原已交付historical/current业务未变。`offline-history-v2-release.txt`、初始`offline-history-first-release.txt`。所有现有资源已向根协调者归还。新 `offline-history-evidence-whitelist.json` 仅增此纯离线两次原证，不修改此前实机业务白名单；私有长tool body截图仍原样在私有目录，按最小白名单只列SHA/不复制；不归档DB/原生私日志/凭据/未经白名单的文件。
