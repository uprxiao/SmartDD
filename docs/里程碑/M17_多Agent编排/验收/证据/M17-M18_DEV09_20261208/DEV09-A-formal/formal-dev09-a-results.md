# DEV09 独立正式验收 A：M17 A044–A066

- 原冻结245 overlays +19 approvedAssets 全哈希精确；完整4720 entries，仅1私有测试夹具变化，逐运行精确 fixture SHA均匹配留存版本，无生产改动。
- 独立42选中测试执行回执：37绿5红；40不同测试，最终37绿3真实业务红。两初始fixture红（A054使用旧member revision、A059 runId字段）保留，私有精确修正各单项复验绿。实际业务红不改不重跑。24个同版精准回归全通过；16新增实际本地正式fixture。过滤未选中的旧测试不算跳过。
- 正式23原ID：20部分通过、3失败（A056/A060/A065），整例PASS=0。所有真实 Native、OS、App、E/S前置仍缺，严格不借research或本地替身当整例。
- 关键业务红：A056最终cancel未收口原M14 accepted队列/attempt；A060已证未发行原键+安全证明+显式继续仍released/granted=false；A065同源原usage异值变更被当普通幂等返回、无冲突待核。详见JSON原精确回执及原测试红。
- 实际Git均为本次私有仓库，2/4/8压力只实际SQLite局部，未达真实60s Native场景、无容量/收费承诺。A059新owner三态实际SQLite，不是SIGKILL。

## 逐正式ID及实际判据

### M17-A044 当前最终版本独立业务验收 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：全部冻结必要28AC实际通过（两次当前版），作者测试和业务验证分列，真实测试入口/命令/身份/退出与清场可证；任何缺项不放行。新版本改变需重新核相关证据

- 1) 锁全部必要当前产物与集成 SHA/规格 — **PARTIAL**：真实当前单票文档artifact ref和精确digest锁定；没有真实最终多票集成SHA/全部AC，不以此替代原项目。（证据键 a044）
- 2) 独立执行项目真实启动/就绪、业务正常异常路径、持久化及清场 oracle — **PARTIAL**：实际私有独立Node字节SHA oracle exit0，改同物理文件字节真实exit1且quality/交付拒；不是新真实中等项目启动/异常/持久业务oracle。（证据键 a044）
- 3) 再用新受控精确快照独立复跑全28AC与作者测试 — **PARTIAL**：恢复同原精确字节后再次独立执行Node SHA oracle得到exit0；原正式28AC及作者真实用例未执行。（证据键 a044）
- 4) 核最后 SHA 前后完整性及未关闭问题 — **PARTIAL**：该私有artifact before/after SHA相同，实际原件校验与gate有效；未核最终真实Git SHA和完整业务问题。（证据键 a044）
缺项：F2真实中等项目、全部28AC两次独立和真实作者/Native、S/E均缺。

### M17-A045 交付门与 M14 终态对账 · PARTIAL · U:PASS / I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：不把 transport completed 当业务完成；真正交付只在当前 Gate 和安全终态齐备、终态对账收口后产生唯一回执，原关系无不明残留、进程排空、原失败/未知历史保留；同键返回原结果，无人工补对账替原权威

- 1) 在必要证据未齐/原生组仍活动时申请交付 — **PASS**：实际作者V1验证/transport完成但B待审，及最后下游已PASS仍有active admission两种时点，实际 finalizeDelivery 均拒。（证据键 a045-061, base-gate）
- 2) 全部必要复核通过、真实集成和当前最终测试后请求 — **PARTIAL**：真实结构化B当前PASS、原终态、下游artifact/质量门全部ready，但仍缺真实交付原收尾proof时拒；仅显式synthetic proof后唯一delivery receipt，无真实Git集成/最终验收。（证据键 a045-061）
- 3) 核原 M14 relation/attempt、父最终收据及队列真实关闭，同时保存旧失败/unknown — **PARTIAL**：真实M14 attempt/turn行+result Revision，actual BotResultService unknown→完整received→同消费者consumed幂等；资源授权原安全drain后释放。M14 relation最终delivered由控制fixture回调，不是实际原parent原生通知/后代。（证据键 a045-061, base-result, ordinary-m14-result）
- 4) 重复交付请求并查原履历 — **PASS**：实际 finalizeDelivery 持久提交后受控lost ack，重复及第二真实SQLite连接读取相同terminal/endedAt，work-delivery-verified事件唯一，旧artifact/review/result保持。（证据键 a045-061）
缺项：真实M14 queued_for_parent回执消费、真实后代进程/排空、当前Git与28AC、E/S缺；生产BotWorkControl尚不装真实verifyDelivery authority。

### M17-A046 交付复盘、反馈及外部权限 · PARTIAL · I:PARTIAL / E:BLOCKED
原预期：团队当前验收后自主交付，不默认等待用户再批准才完成；反馈按缺陷/业务变更处理，历史不改；合并、发布、正式 Skill/规范配置需独立授权，未经许可无真实外部副作用

- 1) 查看负责人真实交付版本、失败/限制、测试证据及复盘 — **PARTIAL**：实际本地最终delivery核准确artifact/Review/Result receipt，真实重新开DB历史可读；非实际负责人的自然交付报告/复盘。（证据键 a045-061）
- 2) 不做用户再验收，检查正常工作完成 — **PARTIAL**：合成已证native安全交付通过host finalizeDelivery，无额外用户再次验收操作；真实App自主管道未装。（证据键 a045-061）
- 3) 用户反馈缺陷/新范围，核相关新授权/版本 — **PASS**：真实已delivered Work禁止直接提出运行中的需求变更，明确新反馈建立另一draft、未确认不建Run、旧Work完全不变。（证据键 a045-061）
- 4) 试在旧工作中自动发布或写项目规范/Skill — **BLOCKED**：未发任何外部发布/合主分支/规范或Skill改动，无实际业务守卫端到端验证；不做未授权外部操作。
缺项：真实负责人交付复盘/用户反馈完整流程和独立外部授权界面、E缺。

### M17-A047 清理只影响安全、已登记的资源 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：只清准确归属、可证排空且获准的目标资源；unknown/待处置保全原证据、用户原目录/终端及独立 Work 不受影响；清理不删除真实审核/版本/失败履历

- 1) 核各真实 owner/路径/物理组状态、保留政策 — **PARTIAL**：实际只在独立私有Git仓库核登记的worktree/branch/base/clean与dirty路径；真实系统Native/活owner未查。（证据键 a047）
- 2) 对已证安全且获准的独立资源执行正式清理 — **PASS**：实际 GitWorkspaces.removeRegistered 对明确隔离clean注册目标执行非force remove; branch与原intent/history留存、workspace archived。（证据键 a047）
- 3) 试清理未知/未收尾或其它工作/用户原路径 — **PARTIAL**：未登记ID拒/实际dirty worktree 非force拒、独立副本与原目录字节不受影响；当前M14 task/project删除guard拒未完child、Git准备/manual terminal。无正式 Work-aware unknown cleanup统一入口，不用低层helper冒。（证据键 a047, cleanup-family, cleanup-child, cleanup-git, cleanup-terminal）
- 4) 重开检查旧版本/原收据与可查历史 — **PARTIAL**：真实新SQLite连接 archived 原receipt保留，原HEAD/dirty 和另一副本不改；原M14历史及Bot审核版本全链清理未执行。（证据键 a047, cleanup-history）
缺项：低层注册worktree清理通过；缺正式Work-aware真实活owner、准许/unknown和系统资源排空的清理端到端。

### M17-A048 同稳定实例跨 Work/修订总活动上限1 · PARTIAL · U:PASS / I:PASS / E:BLOCKED / S:BLOCKED
原预期：同项目稳定实例实际峰值≤1、无需可调入口；队列受理稳定不换人；修订/会话/Work 不重新计数；未完整资格不虚构 Worker

- 1) 使 A 在 W1 真实活动 — **PASS**：真实 SQLite M14 pending/claimed/queue/issue intent入账，W1稳定A占用原slot；native活动行受控。（证据键 a048）
- 2) W2 给 A 受理执行或审核，保留实际队列 — **PASS**：同稳定ID另两Work请求实际queued；原admission重复同id/无额外queue/budget；另一同模型B可同时claimed。（证据键 a048）
- 3) 修改配置/切 Work/新会话并查仍待领 — **PASS**：改A展示版本后旧/新member revision不同但同stable ID，W2/W3仍拒；active计数=1，非模型全局锁。（证据键 a048）
- 4) 排空前任务后按原序领取下一任务 — **PASS**：排空proof缺拒release；受控安全真实状态原slot释放后三条原sequence按ready FIFO重领，独立B保留。（证据键 a048）
缺项：本地U/I稳定槽和真实SQLite队列通过；真实Native峰值、真实系统资源/用户E/S未测。

### M17-A049 不同实例同模型可实际并行 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：不因同模型或同项目全局串行，实际重叠可证；各实例≤1、工作域隔离，结束独立释放，不停止另一；若环境实际容量不足如实阻塞不改判据

- 1) 登记两项无依赖、真实授权票 — **PARTIAL**：独立真Git仓库同真实Profile/model的两成员对应实际分隔worktree/注册路径和两普通合法目标。（证据键 a049-053）
- 2) 让两者实际开始并在活动窗口重叠 — **PARTIAL**：真实两个独立admission同一时间claimed，两个受控native行active；没有真实进程重叠。（证据键 a049-053）
- 3) 核 native PID/turn、各自路径/同一实例峰值 — **PARTIAL**：M14实际工作副本/物理identity分别不同，实际作者分别写私有A/B文件与Git commit（Agent执行替身而非真实native）；原HEAD/dirty保留。（证据键 a049-053）
- 4) 观察分别收尾/甲结束后乙继续 — **PASS**：真实SQLite release A后B保持active原状态；分别释放safe fixture，实Git仓库独立提交正常。（证据键 a049-053）
缺项：同模型原生同时开始、真实PID/turn overlap、真实ACL/容量/S未验。

### M17-A050 同受控写资源与普通 O 冲突 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：A 不抢已有 owner、等真实释放；新的冲突请求按同权威队列条件受控，不让所有普通任务全局串行；Q 可实际推进；同路径等价身份一致

- 1) 真实 O 写活动并查物理 owner — **PARTIAL**：真实 AgentStore ordinary O activity row（native synthetic），Bot不把O算managed slot。（证据键 a050-052）
- 2) A 发请求同路径/真实等价路径独占，Q 请求不冲突域 — **PASS**：实际物理dir和合法私有symlink alias canonical identity相同，A冲突拒且0budget；Q独立private-doc合法claim。（证据键 a050-052）
- 3) O 收尾/真实排空前观察 A/Q，另尝试新冲突 O2 — **PARTIAL**：O结束前A拒，Q受控活动保持；后已登记手动shell unknown/实际冲突阻塞。A实际claim后新 ordinary 同identity受控、无关域不锁。（证据键 a050-052）
- 4) O 排空后按可领取队列追踪 A及后续 — **PARTIAL**：原 O退出和shell受控离域证明后，A原队列id领取，Q不停止，实际释放后同域可用。（证据键 a050-052）
缺项：真实 ordinary/native实际活动、同域互斥与真实系统权限/E/S缺。

### M17-A051 普通不绑定任务既有同根并行回归 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：没有真实冲突与已登记独占时保持原正常并行，未绑定不凭模型名计 Bot slot；无关 Bot 任务不误停止普通 O/Q、无额外独立引擎

- 1) 在原普通任务入口启动 O 和 Q — **PARTIAL**：同冻结M14 actual普通入口 scripted driver独立Task回归，原Bot没有独占请求，非真实App。（证据键 ordinary-parallel）
- 2) 核真实活动重叠、实际写/只读意图与目录 — **PARTIAL**：既有普通同Git根两独立任务受控重叠/原native绑定；非真实OS两进程实际写。（证据键 ordinary-parallel）
- 3) 在另一无关 Work 加 Bot 请求 — **PARTIAL**：独立实际测试普通O不是managed、无关Bot Q可claim；当前普通ownership回归不误伤独立普通Task；非同一真实Native运行链。（证据键 a050-052, ordinary-ownership）
- 4) 原普通任务正常结束后查原会话与收据 — **PARTIAL**：真实独立普通M14原接受队列cancel、Task保持准确归属，同版普通回归；实际App工作区原会话未做。（证据键 a058-064, ordinary-parallel）
缺项：两真实普通Native及无关Bot同时活动、真实写/目录和App E/S未验。

### M17-A052 手动终端冲突安全边界 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：已登记冲突且真实安全未知不得放行，提供明确提示/隔离或有权处置；不静默杀/抢占终端或重发命令；未登记任意外部程序不可承诺互斥，独立普通任务不全局串行

- 1) 在本轮真实终端启动获准长写/保持后代，核出生身份 — **PARTIAL**：仅受控登记 terminal taskId/initialCwd/currentCwdVerified 替身以及真实物理根；无真实PTY或出生时间。（证据键 a050-052）
- 2) Bot 请求同受控写域并观察提示 — **PASS**：实际资源服务对unknown terminal阻止同根，known当前同根仍拒并给具体reason；独立private-doc Q不受影响。（证据键 a050-052）
- 3) 在一例末端状态 unknown，另一例正常释放终端/或选择独立工作域 — **PARTIAL**：受控仅更新该原terminal已可证独立根，A原id方可领取；未杀、未抢实际终端。（证据键 a050-052）
- 4) 核 Bot 继续/等待及未误动其他终端 — **PARTIAL**：实际保存原terminal list不动、Q原active继续，资源释放后同根可领；普通M14删除terminalguard另绿。（证据键 a050-052, cleanup-terminal）
缺项：真实本轮PTY、长写后代/实际退出与原生资源硬证明/E/S未运行。

### M17-A053 同 Git 元数据按必要操作期协调 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：非冲突原生工作可并行，仅实际冲突 Git/共享写操作在必要期等待，真实完整资源准入、无跨项目盲锁，无提交遗失或工作树相互覆盖

- 1) 同时领取不冲突作者任务 — **PARTIAL**：两独立Work不同同模型成员、实际真Git工作副本及claimed资源受控。（证据键 a049-053）
- 2) 触发两次真正会争用公共 Git 元数据/准备/集成的操作 — **PASS**：实际同时调用 GitWorkspaces.create，同仓metadata worktree add通过首个命令控制门观察第二。真实git命令实际执行，无依赖安装。（证据键 a049-053）
- 3) 核冲突资源实际互斥区间和作者独立执行时间 — **PARTIAL**：实际记录worktree add entered/settled时序，峰值1；两实例之后分别claimed/受控原生行active，真实独立源目录写与commit。（证据键 a049-053）
- 4) 证实两 Work 清场与数据一致 — **PARTIAL**：原HEAD和原dirty字节完全保留，两真实副本独立提交不同SHA；各admission独立释放，真Native/集成过程清场未验。（证据键 a049-053）
缺项：实际同仓Git metadata创建锁通过；真实原生工作重叠/正式Bot集成操作锁及S缺。

### M17-A054 作者待已实际空闲时释放；返工重新入队 · PARTIAL · U:PASS / I:PASS / E:BLOCKED / S:BLOCKED
原预期：早于真实安全空闲不释放 slot，A 真空闲等待 B 后可领别件；返工不是免费并发资格，按同一队列再领取，不绕开当前 B复核

- 1) A 真正提交 V1、观察原生状态仍可能活动与待复核 — **PASS**：真实作者A的V1已提交并有current validation，actual M14 turn/slot仍active；另Work同stable A原admission queued。（证据键 a054）
- 2) actual drain 后让另一 A 工作领取，B 独立审核 — **PASS**：实际作者结束待B review不等于安全slot，缺drain拒；安全受控drain才释放原slot，W2领取，B独立可claim。（证据键 a054）
- 3) B 给确证问题触发 A 返工 — **PASS**：真实B结构化FAIL，原A有权same-task reattempt，M14新受控turn/attempt同原binding，先按stable新序排队不插队。（证据键 a054）
- 4) 对账原队列序位、同实例时间和新 Attempt — **PASS**：W2运行时W3先排，返工排后；W2安全释放，返工先试仍拒，W3完成后返工按原seq领；整个SQLite真实，native/rework proof synthetic。（证据键 a054）
缺项：本地联合队列与安全返工证通过；真实原生A空闲、B审查、same-session回执、系统资源/E/S未做：不沿用另版研究。

### M17-A055 联合准入、pre-run 失败及无部分占用 · PARTIAL · U:PASS / I:PASS / S:BLOCKED
原预期：不先占成员/预算等部分资格互等；真实无作用 pre-run 失败可安全释放，不虚构已执行、保留拒绝/失败；未知或仍在途不误释放，不影响无关工作

- 1) 发起 A 候选并制造某资格未满足 — **PASS**：实际硬金额缺真实执行证明、物理资格缺失独立拒，无原A slot/budget/实际queue；真实quote仅fixture。（证据键 a055-066）
- 2) 查看 DB 及无实际 Run、另一合法工作可领取 — **PASS**：另一独立Work可领，A原admission queued但0Run，真实SQLite无部分持有；resource change前后原子recheck独立回归。（证据键 a055-066, base-atomic）
- 3) 再解除约束、注入已证未真正派发的启动失败 — **PASS**：显式合法次型政策支持A claim，受控确证not-issued且未建原native Run；原安全前drain拒，预算held不释放；真实M14 unforked失败回归独立证。（证据键 a055-066, pre-fork）
- 4) 核原收据和实际资源释放后下一票 — **PASS**：受控原not-issued receipt使预算cancelled、used=0且资源安全释放，下一原admission顺序领；另一实际Work不受影响；unknown另测保留。（证据键 a055-066, a060-issued）
缺项：本地联合准入/回执U/I通过；真实启动失败和系统真实未发行/排空S未核。

### M17-A056 取消队列、取消活动与真实排空 · FAIL · I:FAIL / E:BLOCKED / S:BLOCKED
原预期：未派发取消无实际新调用、原历史保留；活动不能单凭 UI、取消请求或超时释放，真实安全才下一队；无关工作、不属于本轮终端/进程不被关闭

- 1) 从 UI 取消待领项，核原 receipt — **FAIL**：actual Work has accepted未发 M14 child及queued admission。正式最终cancel虽然将admission标cancelled，但底层原agent_turn仍accepted、queuedTurns存在、bot attempt仍dispatched，formal未派发取消不收口。（证据键 a056-red）
- 2) 取消活动项并观察真正 stopping/实际后代未结束 — **PASS**：实际活动另child，cancel请求pendingDrain且Work paused；未安全时finalize拒。native后代安全只是controlled proof。（证据键 a056-red）
- 3) 在排空前请求相同成员/资源，核不误准入 — **PASS**：活动未收尾原stable请求保持拒，另Work实际受控active不变。（证据键 a056-red）
- 4) 真排空后再核下一任务及另一 Work — **FAIL**：活动原turn被受控取消+精确drain后才finalize；另一Work仍active，但原未发行取取消状态缺陷实际保留。（证据键 a056-red）
缺项：实际U/I业务红；真实UI/Native descendants/系统资源不计。

### M17-A057 受控长队列与实际高压多 Work · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：每项原始请求唯一推进或理由明确等待/待核，无权限越界、无全局串行、无重放/丢历史、真实安全收尾；同实例峰值≤1且实际可独立并行，不把测试档位、峰值、60s场景或估算声明产品容量/固定延迟/真实收费；实际负荷数据完整

- 1) 每档使用同一正式 build 和新隔离 Work，记录实际身份/配置/资源，启动不同实例、同实例长队列以及普通不冲突任务 — **PARTIAL**：同正式冻结/独立源运行两项目2/4/8个独立Work，每个4请求（3同稳定主+A和1其他同模型）；实际SQLite/资源受控，不启动真实build/driver。（证据键 a057）
- 2) 持续观察队列时序、实际开始/终态、排队不占 Worker、同实例活动≤1及跨成员重叠 — **PARTIAL**：每档真实claim/release循环，按原key/sequence无丢失，同稳定实例峰值1、跨成员claimed同时峰值>1；没有真实≥60s原生窗口。（证据键 a057）
- 3) 混合真复核放槽/返工再领、受控共享冲突/取消独立 Work，检查新资格和长等待不被盲释放 — **PARTIAL**：独立原a054复核安全放slot/返工、a050共享冲突、a056部分取消另证，不是同一高压真实混合链。（证据键 a054, a050-052, a056-red）
- 4) 做最终全量对账及资源、墙钟/吞吐/CPU/内存/SQLite、真实用量或未知及错误测量 — **PARTIAL**：实际每档记录elapsed、rss差值、SQLite页和总唯一请求；实际原生使用量/CPU/长窗口/真实吞吐未测；不冒实际收费或产品容量。（证据键 a057）
缺项：无真实正式build多Work/≥60s原生长队列、混合真实review/rework/实际系统负荷最终对账/E/S。

### M17-A058 正常退出后手动继续已受理工作 · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：重启未完成工作等待继续，不自动发；不重问不变确认稿；原 accepted key/正文/source/turn 不变实现合法 wake，一次推进；原历史/其它 Work 不变

- 1) 保留原 Task/turn、序位和确认稿，正常退出隔离 App — **PARTIAL**：真实两Work pending原Task/turn/正文/确认和FIFO留存；没有真实隔离App正常退出，只有实际文件DB新owner。（证据键 a058-064, close-normal）
- 2) 重开观察覆盖协调器周期，未按继续前比较原生启动数 — **PASS**：实际新SQLite service recoverAtStartup两Work awaiting-continue，未显式continue新增native行0，原key/正文不变。（证据键 a058-064）
- 3) 用户真实点击该 Work 继续（并重复同一操作） — **PARTIAL**：真实control.decide指定W1 continue且重复原key同receipt；同原admission/seq领，受控原turn一次M14派发，无真实UI点击。（证据键 a058-064）
- 4) 跟踪原未发收据/序位及另一工作 — **PARTIAL**：W2仍awaiting，普通原M14队列未被唤醒；原known pre-run old held 恢复另一场景见A060红。（证据键 a058-064, a060-red）
缺项：真实打包App正常退出，协调器真实周期和UI/Native原唤醒E/S未验。

### M17-A059 真实故障窗口 SIGKILL 三态恢复（D22-S1） · PARTIAL · I:PARTIAL / E:BLOCKED / S:BLOCKED
原预期：真崩溃和新旧宿主不同，暂停期新增启动0；原未发 key/正文/turn/队列不变，unknown 原键不重发，只有获权安全新系统续接、不洗旧结果；真实 FIFO、当前证据及关系/进程全收口。无故障触发窗口不得记通过，受控补验与自然链分列

- 1) 从真实 App/Host 受理工作，X 真提交后建立 B 原待审，确认 Y 真原生活动、Z 原序位同时存在 — **PARTIAL**：真实本地X产物与原B pending独立review，Y受控已发active，Z同稳定成员accepted queued及原序位同时exist。（证据键 a059）
- 2) 精确核本轮独立宿主 PID/出生时间后 SIGKILL，冻结旧账和物理组 — **BLOCKED**：未对任何真实App或进程执行SIGKILL；保留控制fixture owner/SQLite原行，仅真实新DB连接。（证据键 a059）
- 3) 用同一正式 build/协调循环重开，新 owner 启动后先暂停观察至少覆盖协调器周期（不改数据库/驱动/新发） — **PASS**：实际 AgentStore.recoverOrphanRuns新owner使Y旧run/turn unknown，X当前文件与原review未执行、Z原accepted不变；未继续前0新增Run。（证据键 a059）
- 4) 有权用户真实继续，核原 accepted duplicate wake 和旧 unknown 保留、符合安全条件的新 system 输入同原 Task/worktree/binding — **PARTIAL**：明确本地continue原Work后未知Y不重发，B独立可领，Z同成员仍等；旧Y未知结果不洗白，非真实同Native新系统输入。（证据键 a059）
- 5) 核 Z 较早队列实际排空后新 Y 才领、当前复核与最终实际交付/物理组 — **PARTIAL**：受控Y安全物理proof后原Z同id/seq领取，未知旧budget保留；真实FIFO native最终review/交付未发生。（证据键 a059）
缺项：D22-S1要求真实精确私有宿主故障窗口SIGKILL/原生Y与复验；本地三态证不能记E/S或全例PASS。

### M17-A060 未派发、已发未知及提交前崩溃窗口 · FAIL · I:FAIL / S:BLOCKED
原预期：已证未发保留原序位 wake 原收据；已发未终态标结果未知、不换键重发；启动前已知无作用且获权才允许安全重试/新必要尝试；原物理安全前不释放资格

- 1) 原键实际受理/预留，分别留未开始与已开始事实 — **PASS**：两独立具体情形：实际预留claimed且runId=null/AgentStore accepted；另已发行synthetic native+unknown budget，原key保存。（证据键 a060-red, a060-issued）
- 2) 在各冻结时点终止本轮隔离宿主并保存原回执/物理身份 — **PARTIAL**：实际未终止OS宿主，使用真实新SQLite连接及new owner重启服务；仅受控窗口。（证据键 a060-red, a060-issued）
- 3) 重开核原 owner/资源及是否确证未发 — **PASS**：现行recoverPreviousOwners使旧claim unknown，资源原active queue/预算保留；未证排空前拒，新owner不重发；精确not-issued取消预算和安全drain成立。（证据键 a060-issued, a060-red）
- 4) 显式继续，区分原 accepted 与已发 unknown 结果 — **FAIL**：已发unknown安全排空后下一原请求按seq领，旧unknown不再派；已确认未发行原accepted输入经安全proof+显式continue后仍只返回released/granted=false，无法原key唤醒。（证据键 a060-issued, a060-red）
缺项：真实S故障/物理owner不可核；已证未发行本地正式判据发生业务红。

### M17-A061 已提交/审核/集成回执后崩溃恢复 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：不因重启假设 Git/原生/测试成功或重做未知副作用，确证已接受/完成不重复消费；当前已持久 PASS 可以按安全真实状态推进集成，旧 unknown 不伪造结果。无需另写恢复驱动/手工改账

- 1) 执行真实当前操作、在已冻结断点产生真正私有宿主终止 — **PARTIAL**：实际本地候选artifact/审核PASS和交付receipt持久完成；交付提交后受控抛lost ack。没有真实私有host进程终止或实际Git集成前后。（证据键 a045-061）
- 2) 新宿主读取原键/实际 Git SHA/批准/队列，暂停不推进 — **PASS**：实际新SQLite连接保留原artifact bytes、Review ID、原M14 attempt/result receipt和终态；未新派活。（证据键 a045-061）
- 3) 有权继续或原键查询，核各持久状态进入统一循环 — **PASS**：重开后同原finalizeDelivery返回exact settled状态/时间，recoverAtStartup不把delivered重新执行；旧result仍幂等。（证据键 a045-061）
- 4) 核原任务/版本/复核/集成/交付数及实际安全收尾 — **PARTIAL**：原attempt集合/版本与review/消费结果完全相同，delivery verified事件仅1；实际Git SHA/原生进程排空未验。（证据键 a045-061）
缺项：F4四真实crash窗口中的真实终止、实际Git集成及物理/系统安全S未测。

### M17-A062 会话握手不等于可恢复真实历史 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：原 native ack/native_confirmed_at 不是完整 resume 证明；可核真正原历史的才原会话续接；已证未派发启动失败有明确权利才记录新 binding 非原会话；unknown 保留、不重发、不能假称 same session

- 1) 启动后分别保全实际 native session 元数据和可读原生历史 — **PARTIAL**：同冻结AgentRunService脚本driver普通原绑定、native confirmation与代次/历史记录测试；实际原生历史不存在且不冒握手为完整resume。（证据键 native-binding, not-confirmed）
- 2) 精确终止本次原宿主/组，恢复时检查实际 thread/binding — **PARTIAL**：同native id兼容续接与不兼容新绑定的本地脚本合同已验；无真实thread history和真实新旧宿主终止；Codex实际代码 thread/resume excludeTurns=true，生产Bot资格另未安装。（证据键 native-binding, base-qualification）
- 3) 对已知 startup rejected、可证未发行原输入的例走明确有权的新兼容 binding — **PARTIAL**：实际未确认绑定不resume、启动前拒有unforked receipt，启动中未知尚存保留occupancy；真实新兼容binding获权流程待验。（证据键 not-confirmed, pre-fork, startup-still-owned）
- 4) 对未知原生历史例核原键，禁止伪造原历史 — **PARTIAL**：同版发送前协议拒/unknown不重发、原orphan历史保留。当前DEV09 managed-rework独立原红保留，不能把另版fix当此冻结native PASS。（证据键 send-unknown, ordinary-restart, base-rework-red）
缺项：真实可读原生history、实际thread/binding探测与新旧宿主/PID、真实Native恢复S缺。

### M17-A063 旧 owner 尚存及迁移/并发双宿主保护 · PARTIAL · I:PARTIAL / S:BLOCKED
原预期：新旧不同时拥有同一业务写权，schema watermark 不替代真实 owner；确认旧物理安全再启动可获权循环，未知占用不能全局放行；不误杀独立用户/进程

- 1) 持锁且有真实活动旧 Host，启动第二个候选 owner — **PARTIAL**：同冻结真实本地DB文件 acquireDatabaseAccess shared/maintenance gate；两live client维护锁拒；old live/unknown process identity由受控fixture证明，不是两个实际隔离App。（证据键 db-shared, db-stopped-running-unknown）
- 2) 观察真实维护/执行身份拒绝、无重复派发/无旧 orphan 意图被自动 finalize — **PARTIAL**：真实维护/启动activation拒旧live/unknown资源，schema/file mirror不能代DB receipt；Bot旧owner epoch unknown保留原slot，不重派。未证明真实普通运行双宿主入口拒。（证据键 db-stopped-running-unknown, db-mirror, db-live-child, a060-issued）
- 3) 停止精确已授权旧 Host并核实际组安全 — **PARTIAL**：真实local clients.close 后maintenance可取得；无真实宿主进程/组终止，不能声称旧native已安全。（证据键 db-shared）
- 4) 新宿主核恢复记录及手动继续 — **PARTIAL**：实际新DB复核原历史、显式continue后原合法队列按序；已证明未发却永久released另A060红。（证据键 db-shared, a058-064, a060-issued, a060-red）
缺项：真实两个隔离App host业务owner/liveness、原生进程/组不误收口和S尚未执行。

### M17-A064 重开后选定工作与普通 M14 恢复兼容 · PARTIAL · I:PARTIAL / E:BLOCKED
原预期：继续/取消作用准确工作或任务，其他 Work 不由操作而启动/停止；普通 M14 恢复/排队原语义不退化，不被 Bot 额度或全局暂停误伤

- 1) 隔离 App 重开查各原 Work/普通 Task — **PASS**：实际新SQLite owner恢复两Work原状态、M14普通原Task/accepted turn仍在，非实际App re-open。（证据键 a058-064）
- 2) 只继续 W1，取消 W2 的一个待领目标 — **PARTIAL**：仅W1原continue key，W2不自动发。W2控制cancel的admission为cancelled，但原M14 turn仍accepted，已知A056启动收口缺项，不能计完整取消。（证据键 a058-064, a056-red）
- 3) 用原普通入口按原 M14 方式继续或取消 O — **PASS**：实际普通 AgentTaskService.cancelQueued(original O)只取消原O turn，不受Bot预算或W1状态影响；无真实UI。（证据键 a058-064, ordinary-ownership）
- 4) 核每项实际请求/原 key 与状态 — **PARTIAL**：W1原admission/sequence与新受控M14 run精确，原Ordinary状态独立；W2底层待发残留不得伪称已收口。（证据键 a058-064, a056-red）
缺项：实际App/E真实选择继续、W2原取消收口（A056同一缺陷）及完整Native未验。

### M17-A065 实际模型用量、已知/估算/未知与去重 · FAIL · U:FAIL / I:FAIL / E:BLOCKED
原预期：同原回执只计一次，累计 thread total不重复叠；异值冲突待核，实际已有/估算/未知分列，unknown不记0、估算不冒充账单；没有默认固定金额

- 1) 实际短任务保存 thread/turn 原回执、provider单位/模型 — **PARTIAL**：真实SQLite预算operation绑定实际M14 task/turn、模型sample及controlled receipt tokens111/estimate22/charged33；无真实供应商thread usage/币种。（证据键 a065-local）
- 2) 重放相同操作并提交异值冲突夹具 — **FAIL**：同一原receipt重复可幂等，但其权威fixture实际改变originalDigest/tokens111→222/charge11→44后，实际budget.settle直接返回旧settled且无冲突信号/事件，formal“异值冲突待核”失败。（证据键 a065-local, a065-red）
- 3) 保留实际 unknown 及 estimate — **PASS**：真实独立unknown原操作amount=null、estimate.unknown=true，不作为0，原known estimate与真实账单字段区分；unknown operation计入回合。（证据键 a065-local）
- 4) 在 App查看 Work/Attempt 各来源并核汇总 — **PARTIAL**：实际 get summary精确已知/估算/unknown与每原operation，no default hard；没有App E与真实thread cumulative usage去重。（证据键 a065-local）
缺项：异值冲突实际产品业务红；真实provider/cumulative thread/实际App E均缺。

### M17-A066 不支持真实硬限时阻塞准备 · PARTIAL · U:PASS / I:PASS / E:BLOCKED
原预期：不能强证硬金额则拒绝、不派发；次数/估算明确其能兑现的语义，不以客户端阈值承诺最终费用封顶。实际真实硬限仅在全链已证时另按授权验收

- 1) 用户明确要求硬费用上限，真实预检 driver计量/在途/执行能力 — **PASS**：真实当前BotNativeQualification报告硬金额/估算/所需执行能力（no qualified supplier），本地budget policy明确 hard amount，无真实兑现能力；实际原admission blocked。（证据键 base-qualification, a055-066）
- 2) 试受理并查实际调用 — **PASS**：硬金额未核时真实no Run、0 budget/slot/queue，另一Work不受影响。（证据键 a055-066）
- 3) 在已授权对照选择派发次数型限制 — **PASS**：显式合法user policy修订为可核managed-turn ceiling=1；实际同原pending可被领取，已证not-issued安全释放后下一原执行占用额度，后第三拒。（证据键 a055-066）
- 4) 查看实际说明/预算已知状态 — **PASS**：实际原/新预算policy与used/reserved分列，estimate/hard不是默认真实收费保证；真实App与硬费用真实兑现不做。（证据键 a055-066, a065-local）
缺项：本地次数型和硬金额拒的U/I通过；真实provider资格/真实App E、支持硬金额正向未验。

## 原始证据与资源释放

- budget-resource: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/budget-resource；stdout SHA256 180c515963c76f16b7f8c63436329538dc465a01d2e88b6ac6e6d0cbd70bebda；vitest SHA256 dbd233713269840712a2640e5e13d4e4c3b994321a075263aafb0ac9c1842dfe。
- git-pressure: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/git-pressure；stdout SHA256 f609a8908f31b9ea7c0d5336cca3adbffe34e11e2178807f183846bc17828d37；vitest SHA256 fcda53bf49b59c271a0ac8c33dad4154ac68fc0ad465ca09d1c4b2b21de9a89f。
- delivery-review: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/delivery-review；stdout SHA256 43b48a010451cf69286c03ccf15e2382d66e196f362bfd7abdc0e1a895af693e；vitest SHA256 6ac19cca74e1a2e746509dbac0342d6afb5176f0ef15408fc392a940347d47ef。
- author-queue-replay: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/author-queue-replay；stdout SHA256 4976198ed45afa950b6e203131c0489ab42052e977a7aef888e2dbb4cfad1afb；vitest SHA256 ab0449d702517f885ca7702cb378130b06dae2a30c08187c36f56ff3617a2231。
- recovery: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/recovery；stdout SHA256 5d362f688434f41b2a553552a60ae5cd6d7a69f25082b2644c4d40c5b570aa2d；vitest SHA256 0740c75a1cb117ccac1ab6f5788fcacfb0bdf4b7864257c2316c45378ed8b49b。
- three-state-integrity: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/three-state-integrity；stdout SHA256 6867e9e24068a0c9eaae0aacf3458fdc6471d5dc2a906fb8890a55989e257fa5；vitest SHA256 4938c56f6bf1d88e51eeaa283d18d224bf4c3bcfaa5f860572a2e9bdf01e60ef。
- three-state-replay: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/three-state-replay；stdout SHA256 899e8956fc6f36730b9e6ca30f3170d9187030949a838674698a7d92e67b6802；vitest SHA256 48e0a36a6060562bf74743892ba1676f2bb6faef9fbd4a143574baad378764ef。
- recovery-regressions: /private/tmp/willyou-bot-development.g3HVpS/DEV09-A-formal/recovery-regressions；stdout SHA256 271235d2cb5e963e444b5ebd806055d3fecb07fb79027b64149ce6e0aec4d88a；vitest SHA256 3175a37a6443389f6100dd02f49ae2cac10e87c8cc27605365edf72d79b86ffd。
- target: /private/tmp/willyou-bot-development.g3HVpS/DEV09-target；stdout SHA256 60e9f73995284e00a773031d6a79d4d2da794dc14066ca8a16e4aeac2032e1d2；vitest SHA256 969027f3ae304261ab092b6462fbac8ae1807e1cbd76a1bd48e70eb07f98d28c。
- 原业务红A065：budget-resource 原日志/JSON；A056/A060：recovery 原日志/JSON。所有失败断言、原观察值、实际IDs与原因在JSON。
- 原夹具红/诊断两组均保留；所有 command.json 带原执行夹具hash且与源留存逐项核验。
- source-post-check.json/private-test-only.patch 证明无生产改动。所有自身runner/私有Git子命令已退出等待，测试DB afterEach关闭。本地文件证据保留，无socket/FIFO。ps sandbox限制如实说明，无日常进程/真实账号/Native/App/外网或公共账访问。
