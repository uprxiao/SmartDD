# D15 稳定性与原生工作区开发前专项（2026-12-04）

**结论：现有 M14 服务、真实文件/终端/浏览器引擎具备承接 Bot 团队工作的核心能力；新增 Bot Work 映射、审核门闩、同 Bot 与普通任务的资源策略、显式恢复入口仍属本期开发。** 本文件为专项研究原始证据索引，不是 Bot 功能已开发、整机验收通过或发布证明。

## 边界、环境与证据层

- 源码基线：`feature/0.1.8`，`ae18e0007ae7474ff4484d89aabf754c021f0f9c`；本次没有改动生产/原型/共享文档，不提交 Git。`git diff HEAD --name-only -- src/main src/shared package.json pnpm-lock.yaml` 无输出。当前仓库另有前序任务的暂存内容，未触碰。
- macOS 26.6.1 (25G76), arm64；Electron 42.11.14 / Chromium 148.0.7778.280 / Electron Node 24.19.0；43 个生产迁移实际作用于各自独立 SQLite。确切环境见 [environment.txt](environment.txt)，主要运行源码和本机引擎资源 SHA-256 见 [source-hashes.sha256](source-hashes.sha256)。
- **I 层（真实主进程服务及本机过程／原生能力）**：复用当前 `AgentStore/AgentTaskService/AgentRunService/DelegationService/GitWorkspaces/DirectoryQueue`、物理目录及磁盘数据库、Mac 确切 PID/出生时刻/进程组工具；worker 是受控自己的 Python JSON 夹具进程，真实独立 OS 进程/文件副作用，但非 GPT/Claude/GLM/DeepSeek/真实 CLI 模型层。无模型调用、token 或费用产生；母任务和角色决定为夹具驱动，`nativeId` 是夹具会话标记，不等于现有模型供应商持久会话已验证。
- **I 层真实工作区**：使用真实 Electron (非 RUN_AS_NODE) 私有主进程 BrowserService 原生 WebContentsView、Chromium、SHA 校验的 `agent-browser` 0.27.3-willyou.6、现有 Rust 文件 broker/文件根/文件服务及真实 node-pty；仅自建 127.0.0.1 路由及合成 Markdown/PNG，未操作日常 App、浏览器、登录态/凭据、云端或外网。文件树这里验证的是原生文件树**后端数据/lease 与预览**，不是原有 UI 像素、实际团队群消息点击或右侧工具栏已接入。D14 已有 Html/React 等级的前端复用实验证据，本次不重复计算。
- **候选机制**：同成员许可比较与类型化审核账本、Work → 持久 Agent task/run → BrowserScope/文件/PTY 桥接，以及浏览器截图回执 → 已有只读附件能力均为隔离夹具中明确实现的候选，不存在生产 Bot 实例、团队群、审批 API 或锚定的全链路 model/plugin 鉴权接入。真实组件只对它们实际承担的职责取证。所有负面用例限定自己的测试任务、资源、普通文件引用或停机恢复，没有对其他系统或真实账号实施测试。
- 每套独立新目录、环境最小化 HOME/TMPDIR；真实 Electron 私有 userData；只结束确切由本轮 Popen/child/pty 启动的进程；所有成功轮次 SQLite integrity_check = ok，本轮 fixture workers PID/birth 确认 stopped。没有产品开发授权、安装/发布或系统前台验收。

## 1. 多工作并行/队列/去重/故障隔离

实际执行 `multi-r1`： [multi/multi-result.json](multi/multi-result.json)、[fixture-events.jsonl](multi/fixture-events.jsonl)、[host.log](multi/host.log)。5 项检查通过，耗时 1382ms（本轮控制夹具，不是业务模型时长）：

1. 建立三个独立 Work 母 task 及普通任务，在同一项目的两个本地目录并行。三个相同 requestKey 由父 task 隔离、得到三个不同 child/task/attempt；90 次相同委派重放始终只保留三个。W1/W2 同一物理目录，W1 实际写队列 active、W2 queued；另一已登记目录的 W3 active。普通任务与 W1 同目录但仍可 active（M14 保持独立普通任务不被多 Agent 串行机制误拦；**不是全局文件互斥**）。
2. W1/W3 用同一个 fixture profile，且分配为同一逻辑 Bot，实际独立 cwd、nativeId、进程时并行。临时 SQLite 候选许可 cap=1 中同一 member key 的第二项才 queued；同 key 重放不新增票据、另一比较 key 不受阻。候选表中的 `other-project-A` 是不同成员 key 比较样本，**并非实际第二项目的成员并发测试**，不得扩大证明。M14 本身没有生产 Bot member 许可。
3. 取消 W3 后真实进程组退出/队列排空，只有 W3 合法 canceled；W1、普通任务保持运行；W2 仍因 W1 排队。
4. 向确切 W1 夹具 worker 发送 SIGKILL，真实运行/持久 turn 进入 unknown，原生组证明 stopped。候选 business drain 尚未确认时 W1 的目录票仍 active、W2 不发送。此处 business drain 的未完成/放行是夹具标记；真实 native drain 仍执行。
5. 仅在上一步允许完整排空后 W2 才执行一次。W1 失败结果不会重试；普通任务同输入复用原收据，明确新输入才继续，保留相同 fixture native 会话标签。

推论：以 project/team/member/task/attempt 做业务身份，目录与 worker slot 仍交真实 M14；如团队需要同一数字员工默认只能处理一个 Work，新增 host 持久 member 许可（其 key、并发设定、排空释放及重启恢复需实现/验收，不将本候选当已接入）。普通任务、多个成员访问同一目录、手动终端的并发写入需明确用户规则和物理工作区策略；现有队列不能假称锁住其他所有进程。对已存在的 M14 普通委派与普通任务行为保持兼容。

## 2. 三轮独立审核及返工

`review-r1`：[review/review-result.json](review/review-result.json)、[fixture-events.jsonl](review/fixture-events.jsonl)；4 项检查通过，3335ms。真实 M14 父/子委派和持久 attempt、source_kind/通知结果，两个独立 fixture worker 会话。生产 A 每轮创建独立 Markdown 版本/真实 bytes/hash；B 按确切版本/摘要检查。三轮分别 FAIL、FAIL、PASS；A/B 各三个 attempt，6 次均有真实 M14 通知，各一独立 child/native 会话标签，保留 [V1](review/D15-report-v1.md)、[V2](review/D15-report-v2.md)、[V3](review/D15-report-v3.md)。
 
- 真实原生会话 completed、文字 PASS 不等于放行；必须候选 typed receipt 指向匹配版本/hash、不同 reviewer、原尝试结果。
- 先前 FAIL 历史回执有效性下线而保留；复用原 key 可查历史、相同 key 改意图拒绝；V3 的当前 typed PASS 才允许一次交付。重复交付被候选门闩拦；重开候选账本记录仍存在。
- 单独候选 max=2 在两次 FAIL 达 needs-user，V3 未批准；max=3 版本允许第三轮通过。不是实测模型判审质量/模型不跳过保证，也不是现有产品内已执行的门禁。还需实现执行前/交付前强制 typed gate，证据版本冻结与实际 Agent/Skill 输出契约、审查模型故障/超时/明确人工处置。不得用模型文字冒充结果。

## 3. 突发负载和资源边界

`burst-r2`：[burst/burst-result.json](burst/burst-result.json)、[fixture-events.jsonl](burst/fixture-events.jsonl)，聚合检查通过、483ms。六个不同 Work、六不同目录、同时已有六根 task；让出后实际生产 DelegationService 缺省 `maxChildren = 4`（统计 running child rows）同时启四，另外两项后续进入，全部真实各执行一次、队列释放。该 4 并非总模型/父任务/browser/PTY/硬件进程的统一并发上限，也未测真实供应商 RPM/TPM/并发费用。

| 本轮夹具采样（单次，非普适性能指标） | 实测 |
|---|---:|
| 90 次并发重复委派调用 | 总 9ms；调用等待 p50 3.46ms、p95 8.25ms、max 8.58ms；3 个委派 |
| 三 Work：母任务让出至两写 child active | 546ms |
| W3 取消至真实进程/队列收口 | 36ms |
| W1 worker SIGKILL 至持久 unknown | 5ms |
| 有条件 business drain 放行至 W2 真实启动 | 85ms |
| 六 Work 让出母任务至四子任务 active | 113ms |
| 六 Work 让出至子任务全部完成 | 298ms |
| 4 fixture worker 压峰样本 | Host RSS 97.86 MiB；worker RSS 求和 40.36 MiB |
| 三 Work/普通任务峰采样（四根进程） | Host RSS 85.03 MiB；worker RSS 求和 60.12 MiB |
| 浏览器联合探针（详见 §5） | 三页加载 150ms；三快照并行 160ms；三 PTY 读文件 44ms |
| 三页重建后 Electron 当前 7 类进程合计 working-set 样本 | 837584 KiB ≈ 818 MiB；其中 main 310624 KiB；3 fixture worker 30.47 MiB |

内存数为 OS RSS/working-set 简单相加，可能共享，非独占峰值。时延测量含当前主机调度、SQLite、启动夹具和状态机；无模型请求、网络时延、上下文消耗；父 task 并行、真实账号、多模型负载和长时间未测。开发中以真实 CLI/订阅/API 采样，预算、小批并发、取消/限流/延迟与可恢复的队列保留、任务可见状态分别验证。本轮数据只作空载控制层基线，不宜用作上线 SLO 或价格推算。

## 4. 宿主真正崩溃与恢复

`crash-r3` [crash-driver-result.json](crash/crash-driver-result.json)、[crash-ready.json](crash/crash-ready.json)、[crash-recover-result.json](crash/crash-recover-result.json)、[fixture-events.jsonl](crash/fixture-events.jsonl)。
 
外层 Python 驱动用 Popen 精确身份启动独立 Electron RUN_AS_NODE 测试宿主，读真实 PID/出生时刻检查点；W1/W3 与普通任务实际 active、W2 仅 accepted/queued。终止确切宿主 SIGKILL（真实退出码 -9）；真实进程组停止耗时 18ms。重启独立新 OS 宿主打开同库（非重建数据），从生产 AgentStore.recoverOrphanRuns 标记三个已开始未完回合 unknown/HOST_RESTARTED，恢复时无自动执行。新宿主测试 3 项通过，4159ms；外层启动/等待回执 4228ms。

1. 检查旧进程组已退出，W1/W3/普通任务旧回合保留 unknown，旧写占用按真实 native drain 释放。
2. **原自动恢复假设的红测保留**。生产 AgentTaskService 构造器显式将重启后所有 accepted 队列设 paused（源码注释“重启后排队的输入保留但不自动发出，等用户再次提交或取消”）。第一次测试错误期待 W2自动启动，等待20s后超时；当时实际旧排空完成、旧 W2 队列和 accepted 保留而没有 run。这是已存在、符合保守恢复机制的行为，不是目录队列失效。新的独立复验观察 2201ms（2 次真实协调 tick），W2 仍 accepted/queued，task snapshot stopped。
3. 在隔离 I 层直接通过 `AgentTaskService.submit` 显式新增用户继续指令，W2 先消费原 delegation accepted（一次），随后执行显式新用户输入一次、保留两种 source_kind；两次运行对应不同已接受输入，非原输入重复。W1/W3 unknown 各一旧 run，不重发；普通任务原 key 返回旧 unknown，只有显式新指令才能按 fixture resumeNativeId 继续。真实数据库 integrity ok，无残留夹具进程。

建议：Bot 团队“宿主重启”显示哪些任务结果未知、哪些仅接受尚未运行、审核状态/待用户决策；显式“继续未发出的工作”或取消，保留原 request/attempt 标识，未知结果先核对。现有底层可实现上述恢复，但不能把普通 task paused 自动解锁成团队自动重试。本次用新用户输入触发已有服务继续，不是 Bot 团队恢复按钮 UI 验收。

## 5. 真实原生浏览器/文件树/终端联合复用

`native-workspace-r2` [browser-result.json](native-workspace/browser-result.json)、[fixture-events.jsonl](native-workspace/fixture-events.jsonl)、[host.log](native-workspace/host.log)；8 项检查通过，1551ms，带 3 真 WebContents/3 真 PTY/3 文件，端口仅 127.0.0.1 ephemeral。

1. 创建实际 M14 task，A/B 同项目不同物理目录，C 另一项目；真实夹具 worker 在各 cwd 写同名 Markdown，返回当前 task 专属 Artifact 链接与本地网页链接，真实持久消息 item_id。
2. 经现有 MessageLinks 解析受任务关联的链接，再由现有 BrowserWorkspace 创建标签、BrowserPageRegistry 实际 WebContentsView/native Chromium，HTTP 服务器只为这三个自建 route 响应。3个 pageId/webContentsId 分离，A/B共享项目浏览器 profile（不能承诺它们 Cookie 独立），C另一 profile；URL、title、DOM marker 全部吻合。 
3. 用真实 BrowserService `snapshot` 调已校验的 native agent-browser helper，三个活跃 Work 各 snapshot 实际可见内容： [A](native-workspace/native-snapshot-work-A.json)、[B](native-workspace/native-snapshot-work-B.json)、[C](native-workspace/native-snapshot-work-C.json)。Scope 的 Work/run 活跃关系由候选桥接检查现有 M14 run identity；非生产 Gateway 整链路。
4. 现有 FileSourceResolver / FileRootsService / Rust `willyou-files` / FileService 打开对应 task-cwd 根、列真实树数据、按 Markdown 行号 link 定位、打开真实文件而非合成展示，SHA 校验各份实际内容。A/B/C 同名不同字节；当前 task 对另一 task 的 item 不可用，另一独立 owner 的文件 ref 不可用（普通隔离判据）。
5. 真实 BrowserService captureScreenshot，1920×1280 PNG，三次约 75/61/61ms；确认 PNG 实体、SHA 与浏览器回执一致、人工观察三张图完整且各 own marker 正确。候选主机由已知 engine 回执打开现有 FileService read-only attachment（不让 renderer 自报绝对路径），字节 SHA 保持一致。[A](native-workspace/capture-work-A.png)、[B](native-workspace/capture-work-B.png)、[C](native-workspace/capture-work-C.png)。不是产品 UI 截图。
6. 三个现有 node-pty / AgentManualTerminals 真实 shell，按 task-cwd 单独起；重复打开同 task 仍同 ptyId，三个确切进程独立；执行固定本地 printf,pwd,cat 查看各自 Markdown，真实 cwd/内容标记吻合；关 A，B/C 留存。[A](native-workspace/pty-work-A.log)、[B](native-workspace/pty-work-B.log)、[C](native-workspace/pty-work-C.log)。手动终端未获得 Agent 业务身份。
7. 关 A 浏览器标签，确证 A WebContents destroyed，其他两页/选中状态不变；A 重开获得新 pageId 并正确恢复自己 URL。
8. 关闭/重创实际 BrowserService，从同 SQLite 恢复三个 task tab metadata；惰性重建三个不同 WebContents，引擎真实加载正确自有 URL/DOM；候选已结束 scope 拒绝调用，另一个 Work 的活跃 scope 仍可实际 snapshot。关闭全轮自建服务/worker/PTY；不据此称 App 重启所有浏览器/终端状态已恢复（真实 crash 另见 §4，但本浏览器项为 BrowserService 重建）。

**实现交接界限**：用户要求右侧原本文件树、浏览区、终端、标题栏原样复用，应在现有 renderer WorkspaceShell/任务框架接入 Work→task/scope 链接，不新造 Bot 文件树。本次证明原生三组件能够从同一真实 task 身份找到实际成果，且切走/回去只影响对应 scope。已有 M9/M12/M14 的 UI、交互、系统范围原样保留；仍需正式接入后的实际打包 App、消息点击、文件树层级/长文件名/截断/拖拽/预览、标签/布局/主题/焦点和跨平台验收，不以这组 native I 层替代。

## 6. 原始红证据与修复边界

| 失败 | 实际原因 | 复验 |
|---|---|---|
| [red-burst-key](red-burst-key/burst-result.json) | 夹具 requestKey `load-0` 不满足生产 8–128 字符规则 | 改测试自身 stable key `load-test-*`，真实6 Work 绿，无生产变更 |
| [red-crash-autoresume](red-crash-autoresume/crash-recover-result.json) | 原研究假设 M14 会自动恢复 accepted 队列；现有合同有意暂停，20s 无新 run，资源已释放 | 独立新宿主复验“保留暂停，用户显式输入后原队列FIFO”（§4）；此不是把失败改名通过，原自动假设必须弃用 |
| [red-crash-driver-shape](red-crash-driver-shape/crash-recover-result.json) | 夹具误从 queuedTurns 投影读 status，实际该投影不含该列 | 仍用真实 store.turn(turnId) 权威字段，独立新宿主绿 |
| [red-browser-preload](red-browser-preload/browser-result.json) | 私有 Vite bundle 的 app.getAppPath() 不在仓库，默认 JS对话框预载文件不在临时目录，BrowserService 合法拒绝开页 | 注入已有真实 `out/preload/browser-prompt.js` 的构造参数，保留拒绝语义、新隔离 Electron 绿；不改生产或跳过预载 |

另一个启动器尝试 `./crash-driver.py` 因测试文件没有执行位而退出126（未启动宿主/业务）；使用 `python3 crash-driver.py …` 正确启动复验。Vite 构建日志保留其 Rollup 注解警告及 bundle hash（构建通过）。

## 7. 复现步骤（私有新目录）

脚本均在 [scripts/](scripts/)。进入仓库以核对 [source-hashes.sha256](source-hashes.sha256) 范围，使用已准备本机依赖、真实 Electron/native helpers 及同版本资源，不需登录/模型账号。脚本路径守卫固定 `/private/tmp/d15-stability/` 和仓库路径；已有研究运行目录仍存在，重跑必须使用新唯一 leaf 名，绝不覆盖原证据：

```sh
mkdir -p /tmp/d15-stability/{home,tmp}
# 若从归档恢复，先核对 /tmp/d15-stability 是本轮所有，不用危险目的地。
# 将 scripts 中 runtime.ts、host-study.ts、browser-study.ts、build.mjs、
# fixture-native.py、run-host.sh、run-browser.py、crash-driver.py 复制到该私有根。
# 依赖在原项目；若不存在该专用 symlink 才创建：
test -e /tmp/d15-stability/node_modules || ln -s /Users/liubu/hx/4.uprxiao/SmartDD/node_modules /tmp/d15-stability/node_modules
cd /tmp/d15-stability
node build.mjs host-study.ts host-study.cjs
bash run-host.sh multi rerun-multi-unique
bash run-host.sh review rerun-review-unique
bash run-host.sh burst rerun-burst-unique
python3 crash-driver.py rerun-crash-unique
node build.mjs browser-study.ts browser-study.cjs
python3 run-browser.py rerun-native-workspace-unique
```

`host-study-before-burst-key.ts` 保存 multi/review 初跑与 burst 红测源，`host-study-before-crash-hold.ts` 保存 burst 修正与初次 crash 自动恢复红测源；其后的最终 `host-study.ts` 只校正恢复观察，其他已测项保持。精确旧红脚本也在相应红证据子目录。原始任务 DB 都是完全合成，实际运行留在本轮 `/tmp/d15-stability/<run>/host.sqlite` 等；归档只包含可复跑脚本、独立结果/原始本机事件/截图/输出和哈希，而不复制本机用户目录、构建包或浏览器缓存。若需查旧 DB，仅限该隔离路径。
 
本专项成功检查数：多 Work 5 + 审核4 + 突发1 + crash恢复3（外层实际身份/终止两项配套）+ 原生工作区8 = **21 项断言组**，不是 21 个用户用例、不是完整 Bot 覆盖率。必须保留的研发未完成：真实模型与 Skill 的质量/回合率/费用、真实 Bot 模板和团队记忆/版本、真实队列 member 资源策略、应用级恢复和审批门闩、生产工具关联及打包 App 跨平台验收；D15 其他同批模型/记忆实验独立归账。

