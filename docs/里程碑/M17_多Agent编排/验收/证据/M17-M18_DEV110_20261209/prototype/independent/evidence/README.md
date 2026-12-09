# DEV110 独立原型 P 构建／真实浏览器环境诊断

范围：冻结 DEV110-source/prototypes/m6-codex 的 ProjectTeamPreview.jsx（SHA256 4fc1796dd27d4e2c45c4ecf7de4277df83e501fa2e2912f888108faa627e2fe8）B0.12 模型与推理档目录／B0.11历史原样分支，**仅合成 P 原型，不是生产 App 或正式验收通过**。不写生产源或共享原型、无真实数据、无模型/网站调用，无系统焦点操作。

## 实际构建与源码核验

- 原父任务私有副本深度错误导致 Vite config ENOENT（缺对应根 node_modules）；原实际退出1及完整日志保留。新根只复制原型约11 MiB/668个文件，父项目相对树连到冻结 src、scripts、resources 和已装依赖；原型 node_modules 为私有目录，各依赖链接，不复制大库。首次正确层级但未连 resources 的原构建失败同样保留（Rollup 根 resources 应用定义找不到）。添加冻结 resources 链接后同原配置实际 Vite6.4.2 构建通过，耗时10.91s，Sites prepare-sites-build 同退出0；依赖注释及大 chunk warning 保留，不发布/安装。
- 实际 build 输出清单可复核（不归档大构建目录）。原型冻结源与私有副本668个文件构建前后逐 SHA 一致。DEV108→DEV110 历史条件分支中的底层Agent/模型/推理等级原旧选择标记与逻辑 740 字符逐字相同；project-bot-model.mjs 文件 SHA 全同。此为源连续性，**不是历史页面实际操作**。
- 本独立原型副本按 AGENTS 指定六个模型测试文件实际 node --test：46/46 pass，0 fail/skip。父任务已有更窄模型31/31，均为逻辑测试，不代表浏览器或真实产品。无正式新增通过数。

## 真实 headless Chrome 局部观察及阻塞（不能声称 UI 测试通过）

- 新独立 Chrome/158.0.8127.108、私有 user-data-dir，启动准确 PID85428；新 loopback 静态服务器仅127.0.0.1，DevTools private target 精确绑定，关闭后台联网、外部页面 URL 受代理和 Fetch 允许名单限制，不关闭 Chrome sandbox，不抢任何系统焦点。当前原预览真实导航 Page.navigate 超时；Network 发出本独立 loopback '/' 请求事件，但 0 实际 HTTP 到静态 server，0到产品 DOM，0真实 UI 点击/输入，0非 loopback page requests，空白实际失败截图保留。此次无原型业务断言执行。实际 Chrome stderr 出现 CVDisplayLinkCreateWithCGDisplay -6670，Browser.close 后 teardown watchdog、退出2；不猜测根因或判产品功能红。
- 为区分代码／server／环境，第二独立极小 loopback 探针：Node 本机实际 HTTP200，自检静态文本可读；新准确 Chrome PID87682（禁 GPU 作为显示诊断，仍正常浏览器安全）Page/Runtime/Network/Fetch.enable 均收到 CDP 回执。真实 Network.requestWillBeSent 精确新 loopback /chrome-probe 但无 Fetch.requestPaused 及实际 Chrome HTTP 到 server，7秒 Page.navigate 超时。Fetch.disable 和 Browser.close 回执取得，Network.loadingFailed net::ERR_ABORTED，退出2。未经验明原因，不替换/放宽原安全策略、未继续重试。
- 两个准确 PID 独立后验 ESRCH，精确私有 profile 命令匹配无进程，各自静态/调试四个端口（65150,50815,65156,50817）均实际 ECONNREFUSED，服务器关闭。未读取或触碰任何其他窗口、账号、进程。私有 Chrome profile、临时库、依赖和构建 dist 不入证据白名单。

## 未执行的真实 P 页面判据

驱动已编制并通过语法/动态表达式编译预检，但仅在实际导航前失败。B0.12 六岗及当前双模型目录、搜索（保留原已选目标）、显式模型/档位选择、Profile 切换时原模型/档位不自动替换、原缺失目标与明确未选档位、保存/重开、项目成员取消独立性、B0.11八岗旧目录/旧默认自动选择等五组真实 P 验收均未观察。不得把模型测试/源码对照/空白失败截图计入真实P或正式B006/B007通过。待独立可用 headless 环境再按本脚本同判据进行；不占日常 App 和系统前台。
