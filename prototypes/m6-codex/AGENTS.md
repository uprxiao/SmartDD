# Bot B0.12 / D41 — 2026-12-07（当前共享原型）

- 依据 M17 R0.26／M18 R0.23、T1.12、A1.12 及 D41 六岗配置 R0.3。默认 `?preview=m17` 为 Bot/团队模板，`?preview=m18` 为项目群，`&qualityRules=1` 为现有项目工作规则页；`&botVersion=0.11` 为旧八岗原型历史回看，搭配 `&qualityRules=1` 回看原 D32 规则候选。旧 `legacy=1` 入口继续独立保留。
- B0.12 只内置六岗研发团队，主架参与强绑定同一个独立架构师完成当版设计及实现评审（实现工程、业务两维），QA 独立用例由产品核业务覆盖。普通 Bug OFF 只在原复现、有限修复/自测、必要覆盖的合成事实满足后登记 NOT_REQUIRED；ON 须指定不同于研发、QA 的项目 Bot 审当前版。团队规则修订只影响新 Work；自建非研发团队使用独立成果规则，不套软件专项门。
- 合成场景拟定依赖计划，宿主模型演示诊断、质量门、原尝试未知、返工、成员单活动槽（内存逻辑），统一现有计划、任务、成员、成果四页签及 M14 右侧工作区。模型角色/档位/权限、Skill 包、真实运行及持久化均未接入。无正式通过按钮；模拟回执测试控件不是产品真实执行。
- 验证：`node --test tests/team-b12.test.mjs tests/project-bot-d10.test.mjs tests/project-bot-d11.test.mjs tests/project-group-d09.test.mjs tests/project-team-model.test.mjs tests/team-quality-preview.test.mjs`，完整 `node --test tests/*.test.mjs`；`tests/team-b12-ui.mjs` 使用隔离 loopback Vite 与本地已安装 headless Chromium/Playwright，证据及限制见 M17/M18 B0.12 原型说明。禁止修改真实产品代码或日常配置。

以下为历史规则与依据，在当前 B0.12 发生冲突时以本节为准。

# D32 成果条件复核候选 — 2026-12-05

- R0.24/R0.21：用户认可官方任何实际代码改动双评审、按可信成果条件触发、非固定九人流程，通用宿主核验。原型新增隔离参数 `?preview=m18&qualityRules=1`：现有项目团队工作规则的合成配置、独立任务投影片段；新/编辑规则和模拟回执仅内存。普通 B0.11 入口、历史 8 人合成阵容与执行器未改，不是生产准入或正式开发授权。页面/编辑权限及其他默认复核关系待评审。
- 复用现有外层和主题，仅维护上述候选增量。验证 `node --test tests/team-quality-preview.test.mjs tests/project-bot-d10.test.mjs tests/project-bot-d11.test.mjs tests/project-group-d09.test.mjs tests/project-team-model.test.mjs`，真实原型证据见 M18 原型说明。

# Bot B0.11 / D23 — 2026-12-05

- 用户确认首期官方内置仅软件研发团队；当前库只显示 tt-dev 和其待评审8个旧成员候选，移除文档团队及四个额外官方 Bot。用户可添加自定义工作类型/模板/成员。历史 botFirst* / teamTemplates 合成夹具与实验不删除，不再作为当前官方目录。
- 用户确认官方团队将自动预置当前项目成员之间默认复核；具体成员、模型/档位、Skill、SOUL/SOP、默认映射等仍待讨论。本轮仅调整官方种子显示及现有草稿路径，不在原型中擅自冻结映射；既有 demo 的 D19 关系仅是历史示意。生产源码、M14 外层布局和其他执行规则不动。

# Bot B0.10 / D18 — 2026-12-04

- D17/D18 用户确认单项目 Bot 实例同时实际活动上限1、首轮＋3次自动返工复审、连续4轮审核未通过执行故障、明确临时失败重试1次、重启由用户手动继续；M17 R0.14/M18 R0.11。当前 Bot-first 合成增量展示宿主固定返工规则和故障反馈，原 M14 工作区/旧历史入口不改。
- 当前 Bot 库只用推荐示例：CC·MH / claude-opus-5-5、Claude Code · DeepSeek / DeepSeek-V4.1-Flash、Codex·MH / gpt-6.1-sol、Antigravity·MH / gemini-4-hydrogen；GLM 未接入，备选独立研发槽换 Flash，历史合成 inventory 保留。移除三种伪装为独立 Skill 的占位；真实验证/限制见 D18。
- 现有团队/成员记忆入口展示自动提炼/分级审核及停止使用保留历史政策，只合成手工编辑，不接真实存储/自动记忆/审批/恢复。首期成员额度和重启持久化仍需真实宿主实现及正式验收；本轮不授权生产开发。

# Bot B0.9 / D13 — 2026-12-04

- 用户要求原样复用 WillYou 原文件树；原生 FileWorkspace/Tree/BrowserWorkspace 和 titlebar portal 不继承团队通用按钮、输入、字体重置，沿用实际原生主题变量；不新建文件树。原型与原任务同路径计算样式深浅对照。M18 R0.8，M17 R0.11；前置技研包括真实候选 Bot/Skill/模型、私有与团队记忆，不是正式开发授权。

# Bot B0.8 / D12 — 2026-12-04

- 用户确认其他 UI，补齐 M14 原窗口标题栏三项控制（最大化/还原、底部项目手动终端、右栏打开/收起）；展开复用原 M14RightPanel headerTarget portal；底部复用原 TerminalDrawer 的合成项目展示，不调用真实终端。现行 M18 R0.7，M17 R0.11；其余 D11 规则保持。
- 前置技研与实际测试见阶段目录，不等同正式开发或正式验收。

# Bot B0.7 / D11 现行原型候选 — 2026-12-04

- M17 R0.11/M18 R0.6 一个整体 Bot 产品；现有 M14 自然语言委派复用、独立编排后置。下文 M17 默认工作流/跨模型条件仅是历史规则，不作为现行入口或强制模型配置。
- `?preview=m17` 全局 Bot/团队模板；`?preview=m18` 项目群，legacy=1 仅历史回放。项目实例 SOP 选具体另一位 Bot，宿主版本门禁与反馈返工；无模型要求但保留实际访问能力检查。模板不绑定项目实例。
- 群聊及团队工作在任务区域，外层原 M14RightPanel/文件/浏览器复用，文件成果只读合成快照。计划业务阶段、任务具体分工，交接先于执行，成果代替证据，更多工作信息取代概要页签。
- 仅合成内存、非正式开发/真实业务。需求/页面状态和验证以 M17/M18 阶段目录为准。

# M17 P0.8 / M18 B0.3 操作体验迭代 — 2026-12-03

- 用户认可操作更友好、更便捷的原型优化；依据 R0.6/R0.1，正式开发授权未变。现行说明见各阶段原型目录。
- 对话为主的 Bot、紧凑角色视图/目录/预检/工作台；M17/M18 同一内存准备收据与 Run，按原请求核实未知，拒绝后新请求，所选团队执行配置变化阻塞；整页刷新仍重置，不连接真实服务。新 m17-launch.mjs 只是合成候选账。
- 工作流策略可配置次数，未知用量不当作零、不宣称硬成本。Bot 自动分流仅合成明确名称/样例匹配，不确定先澄清。M18 记忆记录带来源和时间，不能赋权。
- 当前入口和复验见 M17 P0.8、M18 B0.3 原型说明；历史 P0.7/B0.2 原型及结果保留。本轮新增 M14 当前会话合成菜单进入 M17，项目仍需显式选择。

# M17 多 Agent 编排原型 — 2026-12-03

- 依据 `../../docs/里程碑/M17_多Agent编排/需求.md` R0.6 与 P0.7 原型，用户确认固定工作流骨架＋受控动态研发任务组，首期聚焦完整需求研发、独立集成工作树与硬质量关卡；禅道接入、跨机迁移和任意递归后置。沿用 WillYou 自身品牌和既有动态委派入口，不是正式开发授权。
- 入口 `?preview=m17`（`&m17=running|decision|roles|settings|empty`、`&inventory=full|single|singleTier|unknownTier|unknown|none`、`&theme=light`）；独立 `M17OrchestrationPreview.jsx`、`M17ConfigurationPanels.jsx`、`m17-config.mjs`、`m17-fixtures.mjs`、`m17-model.mjs`、`m17.css`，App/main 维持既有预览入口；M18 原型 ?preview=m18（B0.2）复用同一 M17 组件，共享 M17M18PreviewHost 内存目录/历史/Team/Run；同页切换，刷新重置。
- 仅合成数据、当前页面内存；不发现真实 Profile/Skills、不启动模型、不接业务服务或写实际 Git。模板骨架和历史定义冻结；任务组先有候选清单，二次预检明确依赖、成员与资源，确认一次才展开；一个角色多候选、唯一默认，显式节点/角色选择优先，不暗换人。专属集成版与证据绑定、返工使依赖证据过期；未知仍占资源直到核实，硬质量关卡不提供人工通过按钮。原型限额/版本标签非生产设定。
- 结构编辑器使用左侧阶段、右侧配置；明确入口、终点及删改影响，官方模板只读可复制，默认独立评审优先不同模型，定义可明确严格跨模型，启动不降级；允许同一模型独立会话时按合成模型明确支持的等级不低于研发（最高/单档一致、未知阻塞），不同模型档位不横比，合成证据不得称真实。依赖等待前置成果，冲突资源按需独占，独立普通任务继续并行；强制只读能力未知时阻塞。
- D06：官方节点主方法＋有序辅助在同一合成 Worker，按需选条件方法须记录理由；项目强制规则优先，阶段类型化产物及版本接力，确认计划收据，不加载全包或执行原生路由。合成版不得宣称真实来源/权限/验证入口/持久化。
- D07：首发官方研发模板外，可加载两项自定义扩展示例、创建新角色/团队/流程；通用组不硬编码领域、组 Skill 正确继承；Bot 按稳定 ID/修订/Team/项目引用共享定义，多对多、旧 Run 来源冻结，停用/归档不取消历史；合成问答/辅助草稿不真实调用模型。
- 检查：`node --test tests/m17-model.test.mjs tests/m17-config.test.mjs tests/m18-model.test.mjs`，原型浏览器验证 `tests/m17-ui.mjs` 、`tests/m17-config-ui.mjs` 、`tests/m18-bot-ui.mjs` 与 `tests/m18-extension-ui.mjs`，保留共享预览的独立回归；历史 P0.3/P0.4 截图和源快照见阶段原型目录。

# M14 统一任务区原型 — 2026-11-16

- 依据 `../../docs/里程碑/M14_统一Agent工作区/需求.md` R1.2 与 `技研/技术方案.md` T1.2；范围、状态与截图见同阶段 `原型/原型说明与变更.md`。原型不是生产开发授权。
- 入口 `?preview=m14`（`&m14=<状态 id>` 直达）。独立模块 `M14TaskArea.jsx`、`m14-model.mjs`、`m14.css`；`App.jsx` 只做入口、路由与右侧联动；`FileWorkspace.jsx` 只能经可选 `openRequest` 接入，不传时 M9 行为必须不变。改动后跑 `npm run test:m14`、`test:m9`、`test:parity`、`test:m13`。
- 时间线参照 T3 固定提交 `fe59fa44d0` 的 chat 组件（尺寸由 Tailwind 类名换算）；底部输入框、左侧栏、右侧文件／浏览器沿用 WillYou 现有组件。只用合成数据，演示控件必须标“合成”。
- 已确认规则须在页面体现：只有文件名不做链接（D2）；没有回退按钮（D5）；Git 项目写入子任务在宿主自建工作副本中与主任务同时进行、主 Agent 合并，SVN／普通目录写入子任务等父本轮结束再启动（方案 B）；进入子任务视图右侧切到其工作目录；命令只列执行器支持的项；插话仅对已验证执行器开放，其余只排队；额度受限不自动换账号、不做到点自动继续。

# M13 插件与能力原型 — 2026-11-10

- 依据 `../../docs/里程碑/M13_应用Skill与MCP插件化重构/需求.md` R0.3 与 `技研/技术方案.md`；范围、版本与验证见同阶段 `原型/原型说明与变更.md`。原型不是生产开发授权。
- 2026-11-14 用户确认：M13 设置侧栏“关于 WillYou”所在分组标题统一为 **WillYou**，不用“应用”；原型与正式 App 同步。M6–M12 历史预览保留各自原分组。
- 入口 `?preview=m13`（路由 `m13/plugins|capabilities|ai`）。独立模块 `M13Workspace.jsx`、`m13-model.mjs`、`m13.css`；目录与详情复用 M10 的 `m10-*` 样式，不修改 M10 文件。`App.jsx` 只做入口与路由接入，改动后跑 `npm run test:m13`、`test:parity`、`test:m9`。
- 只用合成数据并只存内存：不读真实插件、CLI 配置、Skill 目录或密钥，不发网络请求。示例结果与“演示”控件必须标明模拟。
- 像素级复刻（2026-11-11）：M13 参考截图 03／04／05 是 Codex 在 90% 缩放下的画面，测量值 ÷0.9 才是 100% 下的 CSS 尺寸；对照时以同尺寸、像素密度 1.8 截原型并叠加，用 `docs/里程碑/M13_应用Skill与MCP插件化重构/原型/截图/像素对照/` 中的测量与核对脚本，不能只靠目视。新截图先用文字宽度标定判断缩放比例。M13 的对齐值只写在 `m13.css` 的 `.m13-shell` 范围内，不改 M10 已验收样式。
- 已确认的规则必须在页面体现：第三方 Claude 运行不应用项目权限与钩子；项目级能力只在本项目生效；带凭据的 MCP URL 不支持转换；缺变量整台不注入；全局模型变化只提醒、不写回；不提供独立 Skill／MCP 安装入口；首期插件只有本地来源，不做虚假的公共目录。

# M12 浏览器自动化原型 — 2026-11-03

- 依据 `../../docs/里程碑/M12_浏览器自动化/需求.md` R0.4；范围与进度见同目录 `原型/原型说明与变更.md`。用户确认 15 项分两批、先按 M9 风格；不是生产开发授权。
- 入口 `?preview=m12`。独立模块 `BrowserWorkspace.jsx`、`BrowserPanels.jsx`、`browser-prototype-model.mjs`、`browser.css`；`FileWorkspace.jsx` 只能通过可选属性（`webTabs`、`webActiveId`、`onWebSelect`、`onWebClose`、`onWebNew`、`webView`）接入，不传时 M9 行为必须不变，改动后跑 `npm run test:m9`。
- 只用合成页面与合成数据，不发网络请求，不读取真实浏览器 Cookie、钥匙串或本机文件内容；Agent 行为只能由标明“演示 · 合成”的控件模拟，不能写成真实 Agent 结果。localStorage 仅 `willyou-m12-prototype-v1`，只存每个任务的网页地址与当前标签序号。
- 网页标签只属于任务：项目视图不显示网页标签；任务没有所属项目时（`App.jsx` 的 `webAllowed`）不传网页标签、网页视图与“新建网页标签”（R0.5 U1／U2）。
- R0.7（2026-11-03）：任务标题栏“新建标签页（⇧⌘B）”直接打开右侧面板并新建网页标签；新标签页为启动页（“工具”只有“文件”，“推荐”为本项目最近访问的网站，`recentSites`）。终端、侧边聊天、新建页面属 Codex 独有，不做。逐像素复刻放到正式开发后。
- 网页标签按任务隔离（D8），登录态 profile 按项目（O10）；网页标签视觉沿用 M9 已按 Codex 复刻的 `fw-tab`／`fw-toolbar`，没有 Codex 浏览器参考截图，不得宣称与 Codex 浏览器一致（D8、§9 C9）。地址栏规则与 Orca `normalizeBrowserNavigationUrl` 保持一致，修改需同步模型单测。
- Agent 只显示活动标记（标签点＋页面发光叠加层），不做动画光标（O15）；暂停时新命令返回 `browser_paused`、只读等待立即结束、写命令执行完当前一条（R07.6）。
- 证书有问题（拦截或按例外访问）的页面不得显示为安全连接；证书例外、站点权限、Cookie 导入只能由用户在界面完成，界面须写明 Agent 无法代为放行。⌘F／⌘L 只在焦点位于网页区域或页面正文时响应，不抢终端与文件区快捷键。登录态元数据存 `willyou-m12-prototype-profiles-v1`，只含名称、站点与选择，不含 Cookie 或密码。

# M10 R1.6 当前原型约定 — 2026-10-19

- 当前已确认规则以需求§12.1–12.20为准，优先于下方R1.5历史描述；本轮已补主流程、邮件单一来源／发件账号及可操作故障状态，依据新增需求§12.21；实际验证与未覆盖项见README顶部，不把原型当后台验收。
- 应用包版本固定于会话；resume不换包、不向能力未知历史自动补入。项目启用、当前连接／权限、健康和加载证据分别显示。应用不可用不阻塞Agent。禅道每项目至多一个当前连接，切换先停止相关运行，失败保留原选择；没有自动兜底。普通编辑不得替换已有账号身份。
- 邮件以Agent处理为主；页面保留配置／来源状态／轻量草稿及结果。默认30天、最大100天。SMTP只影响发送，不阻止草稿。明确结果与unknown分开，不自动重发。每项目最多一个读取来源与一个SMTP发件账号，两者可独立不选；切换不改写旧草稿或旧来源引用，发送前核对绑定修订。首版Foxmail只读本机来源，无导出导入后备。
- 原型仅合成数据。localStorage仍用原隔离键；草稿只保存固定fixture元数据，由代码重建合成正文，不保存用户输入的邮件正文或秘密。真实SQLite、后台、Agent适配不在此次源码修改范围。
- 升级占用状态必须实际阻止模拟默认版本切换；保留历史引用。移除／停用不删业务数据或历史包。首版目标WillYou内macOS arm64＋CC/Codex；模拟准备不可标成真实发现／调用。

# M10 A14 邮件入口收窄 — 2026-10-19（当前设计）

- 当前邮件页面范围以 `../../docs/里程碑/M10_三方应用接入/需求.md` §12.15 为准：Agent处理为主，页面保留配置／状态、轻量草稿和发送结果／调用记录；完整收件箱、独立阅读器及手工写信工作台不作为首版必需交付。复用后台能力，不要求页面先启动Agent。
- 这一决定更新P06/P07候选范围，旧V3画面和历史结果不当作新范围已实现。源码与新状态验证待统一更新；中央终端、合成数据和不自动Enter规则继续有效，不构成生产开发授权。

# M10 应用包设计决定 — 2026-10-19

- 当前需求为 `../../docs/里程碑/M10_三方应用接入/需求.md` R1.5／M10-R10。用户确认应用与一个或多个配套Skill默认打包在一起，应用有独立版本；项目选用应用时一并提供工具和Skill，不再要求两处分别启用。独立通用Skill继续保留原管理入口。
- 应用包随WillYou程序包升级；本地SQLite保存连接、项目绑定、业务记录及版本／迁移状态，升级继续读取原数据。秘密仍由加密存储管理；原型保持合成localStorage边界，不实际操作SQLite或Foxmail文件。
- 用户随后明确授权把本节加入原型：当前V3已补应用版本／包内容、项目内「应用」页签与全局选用同步、配套Skill归属、会话模拟加载及升级演示。页面待用户再次评审，历史V2截图／检查仍只代表R1.3。版本1.0.0／1.1.0和迁移都是演示值；全局／项目状态使用同一个内存源与既有隔离localStorage键。独立插件市场／热更新和生产开发未获本次授权。

# M10 原型与技研授权 — 2026-10-17（历史依据，Skill组织以R1.5为准）

- 用户已认可统一连接配置、项目按需选用、Agent工具调用与可选Skill的组织方式，授权继续Codex REA、M10可操作原型和技术评审资料；不是生产业务开发或发布授权。依据 `../../docs/里程碑/M10_三方应用接入/需求.md` R1.3。
- 入口 `?preview=m10#apps`；独立模块 `IntegrationWorkspace.jsx`、`integration-model.mjs`、`integration.css`；保护既有M6–M9改动。用户截图为目录视觉参考，新增业务页面是待评审WillYou设计，未核对状态不宣称完全一致。
- 范围为禅道Bug＋Story、Foxmail本地读取、单独发件候选；Jenkins仅做扩展研究，不提供真实连接／构建动作；Ticket、飞书、调度不扩入。
- 原型仅使用合成数据，禁止真实账号／网络／邮箱文件访问。localStorage只用 `willyou-m10-prototype-v2`，不保存秘密输入或邮件正文；仅有存在标志和公开示例配置。测试变更使就绪结果失效，停用／断开／项目绑定各自处理。
- 中央终端保留；外部对象引用带实际选用连接，插入当前／最近同项目运行终端输入，不自动Enter。多个目标歧义时不选第一条冒充当前。未知发件不自动重发，旧发送回执不能影响新草稿。
- Codex研究沿用已保存包证据并补新模块，原型不操作Codex账号／插件。真实禅道动作、发件后端／授权、缓存清理及平台仍待评审。用户后续批准正式开发后按阶段入口承接，不以此原型授权推定。

# Prototype Instructions

## M9 visual reference update — 2026-10-17 19:46

- The user supplied a new Codex file-workspace screenshot and explicitly requires identical layout and code highlighting. Use the archived image and evidence limits in `../../docs/里程碑/M9_文件浏览工作区/原型/代码与文件区视觉对照_20261017.md`. Align file tabs with the window title strip, breadcrumb/tool spacing, format icons, line numbers, code typography and individual syntax roles. Keep the production App and prototype consistent. This continues the authorized M9 scope; it does not add a chat UI. Do not claim unverified themes, languages, fonts or states are exact matches.

## Current R3.4 authorization — 2026-10-17

The user authorized fixing the nine remaining issues. Continue that scope; D01 independent terminal/disk view, D07 local-only and full-path drag stay confirmed. Current results are in `docs/里程碑/M9_文件浏览工作区/九项问题处理结果_R3.4.md`. Prototype fixes and the existing App PTY ownership fix are implemented; complete M9 production delivery and packaged acceptance are not complete. The latest user allows REA/Computer Use research, superseding the old user ban below. The historical Computer Use safety denial for Codex still cannot be bypassed through other tools or copies. Older statements of scope/authorization below describe their historical revision when they conflict with this note.

## M9 preparation — 2026-10-17

- Current handoff: requirements/docs and runtime are R3.3-20261017. The user confirmed D01: terminal CLIs operate files under their own permissions and user instructions; WillYou adds no second approval and never attributes disk changes to a CLI request. File viewing/refresh is independent. Only unsaved manual edits require ordinary external-change conflict protection. Production implementation still needs the overall review.
- D07=A is confirmed: M9 is a local-machine IDE-style workspace, with the terminal on the left and local tree/viewers/editors on the right. Complete file-path dragging refers to local paths. R3.3 removes the interactive remote-environment demo switch and its branches; remote host browsing/SFTP read-write/sync are historical research or future scope, not current M9 blockers. Keep normal failed/readonly/unknown states, local capability checks, host-identity rejection, and unrelated existing project SSH configuration. No production integration or release is implied.
- R3.2 removes the selection-edit pending/review/keep/revert lifecycle and terminal-submitted matching. A selection instruction ends at insertion into terminal input, never Enter; cancel closes its draft and cannot stop/undo the CLI. Keep independent synthetic external-file-change and directory-refresh demos explicitly labelled.
- R3.2 file drag: tree files, file tabs and file image previews supply an ephemeral current-task file token. Drop into the terminal inserts the complete absolute fixture path only, preserves existing input, adds a separating space and focuses the terminal; no content, attachments, @ prefix, automatic Enter or implicit task start. Reject control/bidi/invalid path characters rather than sanitising into another filename. Consume successful tokens once; invalidate on drag end, task/root changes or unmount. Keep tab-to-tab reordering. Real root leases, file authorization, native drop and CLI/voice behavior remain production work.
- Read the stage's `开发前收口与待确认.md`. The later user instruction recorded in M9-D14 prohibits further operating or viewing Codex; earlier capture plans are superseded. Continue with permitted existing references and this isolated prototype. The batch counts below are dated history; the model suite still contains 155 tests. Its 155/155 result and the 24/24 focused browser result are R3.2 history, not R3.3 reruns. R3.3 affected local UI checks passed 5/5 and the prototype build passed; no complete model/browser suite rerun.
- Preserve the existing REA evidence of the file workspace (not the browser). Current M9 design, prototype, technical plan and applicable cases follow the confirmed local-only D07=A scope. Production implementation requires the subsequent review; do not interpret prototype code as authorization.
- Start from `../../docs/里程碑/M9_文件浏览工作区/README.md`. Keep M6/M7/M8 and the central terminal. Resource tabs are distinct from excluded task tabs.
- M9 uses synthetic fixtures and its own browser localStorage key `willyou-m9-prototype-v1`. Never read real project files, launch apps, call models/services, or use real credentials from this prototype. Binary downloads use `.preview.txt` and must not masquerade as real Office/PDF files.
- Tree assets under `public/assets/m9-file-icons` are the pinned Apache-2.0 upstream; preserve SOURCE, LICENSE and NOTICE. Private Codex overrides and attachment/tab icons remain explicit differences.
- R3 batch 3 history (2026-10-17; selection-edit review and submitted events were removed by R3.2): business loop prototype — `src/file-reference-model.mjs` (sanitize/pasteData/buildInsertion/selection-edit state machine) and `src/file-viewer-policy.mjs` (MCP viewer policy), both pure and shared with isolated experiments; reference tray + "insert into terminal input" (never sends Enter) + "ask CLI to edit selection" review banner in `FileWorkspace.jsx`; demo terminal in `App.jsx` listens to `m9:terminal-insert` / `m9:terminal-config` and emits `m9:terminal-submitted`. The historical tray/banner rendered above `.fw-footer`. Model tests 145/145 (`pnpm test:m9`); browser check `docs/里程碑/M9_文件浏览工作区/验收/证据/r3-business-loop-check.mjs` 24/24. Production gaps recorded, not fixed: `ptyInputEvent` unscoped (src/main/index.ts:133), SSH host keys unverified (ssh-tester.ts; historical/future remote work, excluded from current local M9 by D07=A).
- R3 batch 2 (2026-10-17): PDF viewer now renders real PDFs with pdf.js (pdfjs-dist 5.4.296, lazy chunk + worker; sources under `public/assets/m9-pdf`, synthetic, encrypted sample password `m9-user` is a demo value). Notebook Markdown uses the same markdown-it pipeline and highlight.js 11.11.1. IME checks must use `imeComposing` from `src/file-ime.mjs` (React synthetic `isComposing` is unreliable). Browser checks live in `docs/里程碑/M9_文件浏览工作区/验收/证据/r3-*.mjs`; run them against the dev server on 4176 with a clean localStorage per case. That batch passed 128/128 model checks. Not verified: real Worker crash, thousands of pages, non-embedded CJK fonts (no cMap configured), real IME, touch.
- R3 first batch (2026-10-17): Markdown rendering now uses markdown-it (HTML disabled) + KaTeX + Mermaid (strict, `htmlLabels:false`, lazy import) + js-yaml; blocks still carry exact source offsets and edit only their own range. Dependencies are exact-pinned in package.json (lockfileVersion stays 3). New synthetic fixtures `docs/Markdown语法全集.md` and `docs/Markdown异常样例.md`. That batch passed 112/112 model checks. Not a CodeMirror equivalent; cross-block selection, math-internal selection, fence highlighting and dark-theme Mermaid are unverified.
- M9 full design QA remains blocked by reference/runtime and feature-parity gaps. R1 ten scenarios remain historical. R2 adds twenty REA scenario groups and three supplemental browser checks; M9 model checks 101/101 pass. Read the execution record: neither these limited synthetic checks nor earlier phase QA prove full M9 parity.

## M8 preparation history — 2026-10-16

- Historical preparation scope: M8 / F21 review artifacts on `feature/0.0.1`. The user subsequently approved production development; implementation and macOS arm64 acceptance were completed on 2026-10-17. Start from `../../docs/里程碑/M8_真实项目导入导出/README.md`; do not revoke that authorization or treat the history below as current pending development. This prototype still uses synthetic data.
- Sender and recipient both use WillYou. Transfer project-associated configuration and passwords/private keys/tokens in an encrypted package; exclude conversation history. Production export queries local SQLite and linked credentials, and import inserts transactionally. Skills are only the source of the first isolated AIS test fixture.
- Code directories have two radio choices: select a local folder (default, empty initially), or explicitly use the read-only source path. Both validate the selected target on the recipient computer; switching retains the local draft. A source package without directories disables the source choice and requires a new default main folder. Persist only the selected path; never overwrite source code files.
- The recipient can choose which attached AI profiles to import, including none and use their own profiles. Import only selected profiles and their credentials; never replace the recipient's existing/default profiles. Counts follow the selection. Always show the unchecked “导入文件中的 AI 配置” master checkbox (disabled with an explanation when no profiles are attached). Checking it selects all and reveals per-profile choices; unchecking it clears all and collapses details.
- Discard confirmation is a separate centered modal shown only when exiting an unfinished transfer, not a card appended to the form. Continue/Escape/dismiss returns to the unchanged draft; explicit discard closes the transfer.
- Export passphrases require at least 8 Unicode characters; keep the existing confirmation and 1024 UTF-8 byte maximum. Do not impose character-class rules.
- This prototype uses synthetic data only. No real file reading, encryption, credentials, network connections or database writes. Keep scenario selectors explicitly marked M8 preview. Actual encrypted AIS files stay outside the served prototype, under ignored `release/`, with the key stored separately.
- Keep existing project editing, task navigation, terminal, M7 voice and settings reachable. Reuse approved Codex typography, icon and spacing tokens. The new transfer-specific layout is proposed; no native Codex equivalent has been verified.
- M8 requirements are the source of truth: `../../docs/里程碑/M8_真实项目导入导出/需求.md`. Record scoped UI results in `../../docs/里程碑/M8_真实项目导入导出/原型/原型说明与变更.md`.


## M7 preparation — 2026-10-16

- Current request is Yoda source research, additions to this approved high-fidelity prototype, and an actionable M7 requirements/technical document. This round does not implement production voice services or publish a release.
- Work on `feature/0.0.1`. Keep the separate local voice experiment on `feature/typeless-special-test`.
- M7 / F17-A uses installed Typeless: a microphone on the home composer and settings test field, plus configurable global activation (used directly in the terminal) and a dedicated voice settings page. Keep every existing page and the terminal workspace.
- Use small M7 labels on the preview entry and voice settings. Prototype scenarios and example insertion must clearly say they are simulated; do not start audio capture, launch Typeless, register native shortcuts, change permissions, or read real settings from this browser prototype.
- Own recording, models, text processing and dictionary stay in F17-B. UI shows request status only; it cannot know Typeless recording status from a successful launch.
- Use the current approved production logo for WillYou (exact spelling): jade teal tile, white ant lifting a barbell, no eyes (2026-10-16 final choice). Sync `public/assets/app-icon.png` with `src/assets/branding/app-icon.png` using the root icon export script. The earlier 06 / 70% design remains an archived alternative. Preserve earlier QA as history and append scoped verification.

## M6 production authorization — 2026-10-16

- The user reviewed the prototype and authorized production integration on the existing `feature/0.0.1` branch, followed by testing and release. The dated decisions below retain the earlier prototype phase history; they do not block the approved production work. This directory remains an isolated design reference. Production evidence is in `../../docs/M6_实施与验收记录.md`.

## User decisions — 2026-10-15

- 2026-10-16 字体补充（`codex-clipboard-IVLNeH.png`）：以实际 Codex 侧栏逐项对齐字体家族、字号、字重、行高、行距、颜色和长标题渐隐，不能仅称“相似”。本机桌面样式使用系统字体与 430 默认字重、14px 正文／21px 行高、18px 标题／24px 行高；浅色截图侧栏 `#fcfcfc`、文字 `#3b3e40`。保留 SmartDD 品牌和业务状态；不把运行状态误当未读状态来加粗。更完整的长期规则见根目录 `../../AGENTS.md` 的“Codex UI 细粒度复刻”。

- 2026-10-16 最新确认（`codex-clipboard-1HSHMT.png` / `codex-clipboard-2MQXQ8.png`）：取消运行任务横向标签和重复面包屑，窗口顶栏仅当前会话标题；左侧项目会话切换，保留各终端状态。更多菜单保留结束／恢复与主题，右侧保留任务信息及新建。终端删除语音按钮，使用 SmartDD 全局快捷键直接输入；首页和设置试用 Mic 保留。原型的终端语音模拟移到更多菜单，明确标为模拟，不注册系统快捷键。

- 2026-10-16 语音反馈补充：唤起中和成功时不弹浮动提示卡；只在失败、权限不足或配置异常时提示。按钮自身保留短暂忙碌状态。原型“演示文字回填”移到顶部预览控件区，不恢复成功浮层，正式产品不出现演示按钮。

- 2026-10-16 补充参考 `codex-clipboard-14gupv.png`、`codex-clipboard-qo0GPi.png`：应用导航选中时使用实心图标与浅灰圆角底，未选中为灰色线框；悬停与选中分别处理，蓝点保留在首页，不能跟随选中项移动。同步生产实现和原型的浅／深色状态；不因参考图里出现 Spaces 而恢复已明确排除的入口。

- M6 steps 1 and 2 only: reference analysis and interactive prototype. Step 3 (production integration) requires the user's review first.
- The user requires Codex's actual layout and UI to be reproduced, not merely a similar minimal style. Keep SmartDD's own functionality and approved ant logo.
- Central task content remains the native terminal; do not introduce a chat message UI or structured tool cards.
- Settings must replace the project sidebar with Codex's narrow app rail, settings navigation, and separate content panel. Match the supplied Codex screenshot for proportions, typography, spacing, color, cards, and controls. Do not retain an additional project sidebar on this route.
- User reference: `/var/folders/xy/r637tyl545g2yc51_mf33l3h0000gn/T/codex-clipboard-gz6EYJ.png` (3024 × 1898 pixels). The rejected first prototype is `codex-clipboard-nZxZBL.png`. Actual screenshots take precedence over inferred styles from the installed bundle.
- Do not claim unobserved pages or themes are pixel matched. Keep remaining reference/verification gaps visible in the QA record.
- Additional user references: `codex-clipboard-6kZoEF.png` (project hover actions/detail popup), `codex-clipboard-WDy1aa.png` (task context menu), and `codex-clipboard-8OhNnB.png` (home/welcome and bottom composer), all in the same clipboard directory, 3024 × 1898. Reproduce the actual home composition and small interactions, including hover-only actions, popup position, outside-click/Escape dismissal and context-menu behavior. Use SmartDD's current menu capabilities (rename, archive/restore, delete); do not add production features solely to duplicate Codex menu labels.
- Latest reference `codex-clipboard-WMKKUc.png`: remove the Spaces entry; keep the clock / scheduled-tasks navigation and its visual states. Scheduling is F16 in the future backlog, not a current implementation. The entry may open a clearly marked planned-feature placeholder; do not create timers, scheduled jobs or real CLI runs. Existing SmartDD projects remain available from their sidebar.
- Functional parity is mandatory: the user accepts the current visual direction but requires every existing SmartDD feature to retain a corresponding page and reachable action. Audit against the current production renderer, not only the PRD. Project editing must expose overview, directories, databases, servers, capabilities and tasks; do not reduce it to name/path. Record feature mapping and gaps. Prototype data remains isolated; actual backend integration still follows user review.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

- 2026-10-16 会话归档追加确认：任务右键／更多菜单仅保留重命名、归档／取消归档，去掉会话删除。运行中先确认“结束并归档”；归档后在已归档列表及搜索可查，支持撤销／查看，取消归档回原项目且不自动启动。中央终端及其他项目／配置删除规则不变。

# D08 M17 P0.9 / M18 B0.4 项目团队共享原型（2026-12-03）

- 用户明确允许按续谈形态重画可运行原型，完成后评审；未授权生产开发。需求 M17 R0.8 / M18 R0.3，历史 P0.8/B0.3 通过 ?preview=m17&legacy=1 或 ?preview=m18&legacy=1 隔离回放，旧合成 UI 回归以该显式路由为准。
- 默认 ?preview=m18 进入项目长期群，?preview=m17 进入公共工作流库，与全局 Bot/团队模板、项目成员与协作策略共用单一内存源和同一 Run/Attempt 模型。用户确认项目名后叠头像入口，群发起的任务不新增普通侧栏行；已有任务原地交接、公共库启动自动建任务，点击成员打开同一实际执行记录候选右栏。
- 项目专属 .will/ 及 SQLite、Agent/Skills、工具调用/成果、身份与授权一律合成演示，整页刷新重置。禁止真实文件、模型、工具、账单、权限或外部任务执行。本轮不改生产代码。

# D09 团队群 P1.0 / B0.5（2026-12-04）

- 用户同意更新已确认需求及原型，待正式评审。依据 M17 R0.9 / M18 R0.4；禁止真实 Agent、工具、权限、SQLite 或 .will 文件写入。本轮仅合成原型，原 D08 历史源和证据保留。
- A 群内选动态或具体固定流，明确目标直接发送；普通问答、否定与歧义不创建 Run。后台预检及原键收据保留，异常或需知悉在群中处理。B/C 原入口保持。一个团队群在同页聚焦多个独立工作；右侧工作列表与成员/任务/计划/证据/概要；群内 @ 消息和合成 M14 执行时间线按 Run/Attempt 投影，不复制执行。
- SOP 配置与动态能力目录、双人阶段评审在团队策略管理；指定不同 Bot 和独立会话/严格跨模型，失败按原生产者和反馈版本返工；宿主硬关卡不可放行。真实读取/运行及跨工作调度/资源仍待技术设计。

# D10 Bot-first P1.1 / B0.6（2026-12-04）

- D10 用户确认方案 A：现行 `?preview=m17` 为 Bot / 团队模板，`?preview=m18` 为长期群；取消独立公共工作流编辑及启动入口；旧底座、M14 普通/临时委派与历史显式 legacy=1 回放不退化。真实开发未授权。
- 源：ProjectTeamPreview、project-bot-model、ProjectSessionPreview 及 project-team-model / project-group-model 和 M17 合成工作台。群首次发送先澄清、准备版本化基线，确认后预检、自动任务计划和自主交付；工作筛选与统一栏宽，负责人/成员会话复用 M14 风格。
- 全局 Bot 模板 vN+含秒时间，项目实例来源版本、实例修订、当前模板差值、手动差异确认，旧接受 Run 冻结。Skill 挂载在 Bot、总体工作流程在负责人，小 SOP 与审核在专业 Bot；团队仅显示有效配置。
- 一律合成内存，不调用真实模型、工具、附件解析、权限、SQLite/.will，刷新重置。验收证据见 M17 R0.10/P1.1 与 M18 R0.5/B0.6 阶段入口。
