# B20 委派公平排队与独立资源并行

2026-12-06，macOS arm64，WillYou 0.1.7 bugfix 候选；[源基线](base-commit.txt)、[源码与测试摘要](source.sha256)、[候选包 SHA256](package.sha256)。本包同时包含 B18/B19 未安装修复。

## 根因与范围

- D40 实际受理旧子任务续接在 10:22:21、新委派在 10:22:24；初次委派立即进入共享写队列，续接在调度时才登记，造成后受理任务先获得写权。事件和运行现状见 [D40-O04 观察账](../../../../../review/D40_真实团队协作流程观察与优化问题清单_20261206.md)。
- 调度把尚不能取得同域写资格的 child 先标成 running 并计入四个活动名额，出现可以独立运行的工作副本被无关等待项阻塞、界面错误宣告运行；反序续接超过上限还会使真正 FIFO 队首难以启动。
- 取消 API 先写 canceled 再调用任务停止，原退役逻辑漏掉已 canceled 关系，未发出的旧输入仍 accepted；重新续接后可能把已取消的任务先发送。
- 本修复统一共享 writer 的受理队位、在实际准入前预判同一个 FIFO 条件而不修改所有权、将取消输入退役；仍在实际派发时验证权限、当前目录身份、父回合和排空。独立副本/已证只读继续按原规则使用有限并发名额。未提交输入仍留主目录，不静默改用工作副本；不能仅依模型自述的文件范围放开同根写保护。M17 的细粒度独立产出域/强制读写策略是后续正式开发。

## 自动化回归与包校验

- 三项原问题 [红测](red-tests.txt)；[取消重放追加红测摘录](red-cancel-excerpt.txt)。[初步绿测](green-focused.txt)；[最终专项 5 个场景](green-focused-final.txt)通过（包括取消旧轮的持久终态与零次原生派发）；[模块及直接相关范围回归](green-range-final.txt) 806 通过、17 原有条件跳过、0 失败，包含原 4 槽限制、同域互斥、可信只读、工作副本、父子收口、定时及 B18/B19 显示回归。
- [受限环境首次回归](green-range.txt) 3 个 Gemini 环回测试 listen EPERM，非业务失败；同样的本机回环在有系统权限的范围回归全部通过。类型检查首次发现新增测试类型声明问题，修正后 [通过](typecheck.txt)。
- [打包](package-build.txt) 及 [原生组件自检](package-smoke.json)通过。首次沙箱打包 [LibreOffice codesign 误报](package-build-sandbox.txt)，同一现有原厂资源在正常系统权限下直接验证成功，重新完整打包通过；未更改资源锁、代码签名或跳过校验。
- 当前 D40 实际运行未受改动，日常 App 未安装候选。原共享写入仍必须按证据释放；同根两个 writer 的安全策略不会因本修复自动解除。

## 真实打包应用 A 层（隔离 HOME/userData，本机合成模型）

候选包 SHA 如上，真实 UI 输入、真实 Claude SDK/Codex 原生会话、宿主 MCP 委派与只读测试库断言。外部模型不参与。测试使用绑定的私有窗口；真实调度不由直接数据库写入或业务 RPC 替代。

- [公平性第二轮](fairness-second/result.json) 23 个显式断言全部通过，另核对真实子任务页等待文案，正常退出 code=0、renderer/server error=0。真实旧子续接与后续新建顺序、重复键、父未释放、单写、结果和两次/一次 attempt 均通过。截图：[父持槽时 FIFO](fairness-second/parent-holds-old-first.png)、[续接运行而新建排队](fairness-second/rework-running-new-queued.png)、[子任务等待文案](fairness-second/new-child-wait-status.png)。[首次执行](fairness-first/result.json) 15 个核心断言通过；最后误要求无竞争时合规空闲父 owner 立即释放，修正测试该约定而非改产品。第二轮中 childStarts 是可变数组，序列断言在对应时点真实执行，经只读 DB 独立核实；报告中的早期 actual 数组引用事后可能显示最终值，保留原始证据不改写。
- [容量第四轮](capacity-fourth/result.json)：12 个核心行为/夹具断言通过；四个共享写请求第一项运行，其余排队，待隔离 worktree 完成准备后 2 运行/3 排队，实际独立启动，不占共享写入队列，原 Git HEAD 与锁文件不变。只读数据库独立验证：[真实时间重叠与目录资格](capacity-fourth/readonly-concurrency.json)（独立原生轮发生在第一共享 writer 的实际开始、结束间；四 shared 的后继均晚于前驱释放；独立槽位 0）、[交付记录](capacity-fourth/readonly-delivery.json)（5 个子轮均 completed、各结果修订 1、关系 delivered，独立分支零变更）。[并行 UI](capacity-fourth/capacity-independent-running.png) 展示真实状态。测试夹具使用隔离仓库、路径守卫的临时 pnpm 包装器只推迟真实离线依赖准备，随后执行实际冻结锁安装；不是产品代码修改或权限绕过。
- 早期容量试验保留：[第1轮](capacity-first/result.json) 驱动的 NVM Corepack 在隔离 HOME 无缓存导致 offline dependency 失败；改用本机真实 Homebrew pnpm 且以独立最小仓库验证。[第2轮](capacity-second/result.json) 核心并行通过，但手写锁文件有额外字节变化触发合法 worktree 合并检查；按实际 pnpm canonical lock 修正夹具。[第3轮](capacity-third/result.json) 隔离 App 启动 Runtime.evaluate 超时，尚未发出任务；[第4轮](capacity-fourth/result.json) 核心均通过，五子结果已真实送达，合成模型对父任务 HTTP 次数的固定假设导致末条回复未收口。失败退出和仅针对隔离 PID 的清理保留，不冒充父回合完整验收。
- [第5轮](capacity-fifth/result.json) 的真实宿主身份守卫/夹具收到上一轮同固定端口的旧隔离原生请求，正确拒绝；核对该旧会话具体 PID、出生及 cwd/私有运行记录，仅结束已识别的上一轮隔离残余 Claude 进程，未处置日常实例。最终夹具按每次运行唯一合成模型 ID 隔离请求，并按最后真实子结果的准确 child ID/attempt 验证 HTTP 请求；不依赖 SDK 每个 native turn 的 HTTP 次数。
- [最终容量第6轮](capacity-final/result.json) **23 个显式断言全部通过**，正常退出 code=0；renderer error=0，当前合成模型 error=0。五名子任务完整交付，每名一次真实、已完成的父端子结果轮；四个 shared 写入按顺序跨实际释放不重叠，独立 worktree 原生轮与第一个 shared writer 实际时间重叠，不占共享队列，源目录干净且 HEAD 未变。截图：[准备阶段](capacity-final/capacity-before-dependency-release.png)、[实际并行](capacity-final/capacity-independent-running.png)、[完成](capacity-final/capacity-complete.png)。[最后执行日志](capacity-run6.txt)、[最终驱动](cap-driver.final.snapshot.mjs)、[SQLite 核验器](cap-verify.final.py)。
- B20 A 层两项约定业务场景共 46 个显式断言通过；未将夹具错误、外部模型能力、人工系统层或历史结果计入。候选尚未安装，[日常包摘要](daily-app-unmodified.sha256)保持原值。

## B18/B19 同包回归

在 B20 同一最终 SHA 的候选包上按既有 B18/B19 私有驱动再次执行，44 项显式断言全部通过（宿主待交接准确计数及真人独立预览、实际 FIFO 继续、历史诊断及恢复/警告显示），无 renderer error，两个隔离 App 正常退出。见 [结果](b18-b19-regression/result.json) 及 [执行日志](b18-b19-regression/run.txt)，复用 [前一批驱动](../20261205-directory-handoff-diagnostics/driver.snapshot.mjs)、[合成原生协议](../20261205-directory-handoff-diagnostics/fake-codex.snapshot.cjs) 和独立环境。与 B20 两场景 46 项合计为同包 90 项显式断言；不是全量验收，也不代表上线模型能力测试。
