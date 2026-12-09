# DEV14a 追加独立真实 App E：B035 / B011

实际冻结包 app.asar SHA `b93e1de1cd0ba0cfb09e092a9199b48a83309ec61ef0a8155bd64b677249563a`，源 manifest SHA `ce20b5f9bcf574b0d79464450e96c65971c7bfcf9e7846c3fe788a179f56acf4`（271 overlay +19 approvedAssets逐一核验）。所有操作独立物理 HOME/userData，实际 package PID/目标/真实 CDP Input；服务器原节点固定 127.0.0.1:64733、只有合成静态 HTML 和精确本地路由，无账号/外部资源/模型/日常 App，也未授跨任务权限。被测网页点击、切换、关闭、重开、成员添加/保存从 UI 操作；生产服务仅创建非被验前置记录和只读核对持久证据。

## M18-B035 · I/E/S 分层：已有合法原任务浏览器正向全部实测；整条仍部分

- 准备：`fixture-source/src/main/core/bots/formal-b035-e-private.test.ts` 仅用实际最终版生产 migrate、AgentStore、BotConfiguration/Team/Work 服务，在实际新固定物理 `browser-data` 上离线创建两个不同项目／普通 idle Task、三条未接受且无 Run 的正式 Work（一个无 owner）。未做任何预置浏览器打开/模型/会话/跨权限操作，测试1/1。原物理路径从头到尾不迁移、不改 gate 绑定。
- 草案负例：真群内真实合法本地链接点击，明确展示“当前草案/消息没有可核的项目浏览器 owner；等待原服务接线，不创建临时 Task 或 Run”；A/B浏览器初末0标签、0实际 WebContents、0 /draft HTTP请求，DB真实 Task2 Work3 Run0 不变。**产品 ownerless 项目真实正向接线仍未实现，不把阻塞算该正向判据通过**。
- 任务 A 实际点击原 Work 链接：项目 `6b82c32a-deb0-435b-9001-209c709e8a36`、原 task `c068932f-a6fb-4c32-9ac5-c3212281cc43`，scope A native WebContents 2、pageId `649cae06-a897-4f92-9246-3d496ae2198c`、实际 URL /scope-a/prototype、title “B035 同名真实本地原型”、DOM marker “A 的独立真实DOM原件”。精确原 App browser.snapshot/实际 renderer data-browser-task/page/SQLite app_settings持久记录/natively captured actual page PNG 协同核对。
- 任务 B 实际点击独立原 Work：项目 `e9395ac3-e72a-42b9-bc8e-62380da4cd5c`、task `6633a475-7de7-44de-b5f8-11f6140fff21`、native WebContents 3、pageId `39c1860f-575b-4109-8882-bd0bbdd3b93a`、原 URL /scope-b/prototype、相同 title、不同真实 DOM marker “B 的独立真实DOM原件”，原持久 ID/归属完全准确、仍非 Bot 执行。
- 同一完全相同 URL /same/prototype：A、B分别从自己 Work 实际点击，真实相同 title/DOM，但两独立 pageId `d2e0ca7f-8772-4c5f-8df6-938e12ed25de` / `a4e5389f-7657-4e07-849a-8ddd3ea6de8e`、WebContents id 4/5，原持久各持两页且ID无交集；实际切回两个普通 Task 界面显示各自具体原页的真实 viewport owner/page。
- 真实关闭/重开：A真实关闭 common 标签后旧 pageId 不在活动tabs、实际 WebContents 4 销毁且原 closed 历史仍登记；实际原浏览器菜单“重开关闭的标签”重新请求同一URL（真实 HTTP），新 pageId `fe4efdf3-2a45-43d4-b502-99e63cd365d9`、WebContents 6、相同原DOM；B原两页ID无变化。原已关闭及他工作ID只读 scoped browser快照中不混入，未将任意跨owner page ref当作UI命令注入。**真实直接定位任意其他/已失效page reference的原文步骤仍留边界**，以及真正用户系统权限审批/跨应用焦点未验，不伪造 S。
- 原任务过期：首轮归档按钮是不可交互隐藏hover action造成实际驱动红，原反例保留；同物理 DB 和原 port 定向新实例正常启动，真正右键任务菜单“归档”提交 B 原任务，SQLite 原 archiving timestamp `2026-12-07T18:53:17.774Z`。回旧 Work 点原URL，UI明确“原文件/网页所属任务已失效”，0新HTTP请求/0新本机页、原 Work/Task记录仍在。没有用数据库变化代替被验动作。
- 两轮始终 tasks=2, agent_tasks=2, bot_works=3, bot_work_runs / capability_runs / agent_turns / agent_requests / bot_admissions / bot_group_question_admissions / ai_profiles / ai_providers / app_secrets 全0；首轮实际 HTTP 五 GET，唯一 127.0.0.1，全部恰好原允许路径（无草案请求），第二轮0。两轮 server.close 后 listening=false。
- 分层：真实 I/E 对精确 owner/原生网页实际 URL/title/DOM/真实标签与无 Task/Run 正向强证据，原 Browser WebContentsView及独立native PNG 是实际系统组件证据，不代替本人或系统权限/外部应用测试。原已经完成的 DEV10 真实 host 路由 I（非实际浏览器）仍独立引用。本个例因 ownerless 正向缺能力与前述直接失效页引用边界保持部分。

证据：`prepared.json`、`fixture-result.json`、`B035-run-1/result.json`、`B035-expired-targeted/result.json`；各阶段原 shell 及 native 实际截图、首次归档驱动红、同物理路径定向实测保存。

## M18-B011 · E 对应全部可自主配置判据实际通过

新独立私有 App 按普通已有项目/单经理 team、未受理 Work 预置：
1. 项目真实“添加成员”，按职责“作者自测”搜索，实际前台原生菜单选择工作类型“功能开发”、模型 gpt-6.2-sol，PID精确检查两次真实菜单 committed；实际候选精确唯一研发工程师，真实“加入”，再打开添加成员、改名称搜索仍同一准确模板、“加入”第二次。
2. 同一个稳定真实模板 ID `9cd79dea-5f40-591d-8f56-ae6384e35f67` 且相同确切revision `cee410c1-72db-4b9a-837a-5ac7e5dca786` 形成独立实例 `df846461-ce7f-4b93-a322-fb69dd40a1ef` / `ed25ee7f-f682-4d8b-a58a-301988daa9c7`，各 V1/来源模板V1、实际模型引用完全相同，界面成员行全ID明确可辨；分别点击详情均真实显示源版本，模板不写回。真实工作规则角色 developer 默认候选下拉同时显示两个全ID且value分别精确。
3. 实际 UI 给甲新增私有记忆，真实数据库 owner/id/revision 属于甲；切乙真实 UI “暂无记忆”、乙 scoped RPC 0且不显示甲内容；实际未受理 Work 成员资源区显示两个独立成员 ID、均无已登记占用。真实 agent_tasks/capability_runs/bot_work_runs/agent_turns/bot_admissions=0。没有真实模型/运行资格、不冒充真实已核专业的动态角色目录或执行额度配额；原 I 用原真实角色目录与独立配置运行边界另核。

**建议 B011 作为对应 E 完成新候选，协调者核同版既有 U/I 后归权威账；无其他新增整例。** 证据 `B011-run-1/result.json`、真实筛选/两个实例详情、角色候选、乙记忆空、群资源截图。未擅加 B004 文件选择专项。

## 原件与资源释放

- B035-run-1：5 raw steps pass；1 原业务动作驱动红实际归档按纽不可交互（并非产品归档拒绝）；原真实 PID58558 exit0/null，无 rendererErrors。
- B035-expired-targeted：1/1原业务判据真实复验，PID59923 exit0/null，无 rendererErrors。
- B011-run-1：2/2 raw steps实际通过；两真实原生菜单提交；PID61296 exit0/null，无 rendererErrors。每次 CUA 先只读精确 PID + 当前 native ready，再绑定同包URL/观察真实当前菜单后点击；最后点击后仅原驱动只读验证，无额外 CUA 自动启动。
- 总 raw 8 pass、1 fail（保留原件后定向修正驱动）+ fixture 1 pass，**不是正式整例数**。3正常退出，无本轮进程/PTY/browser/服务遗留，两个loopback server关闭，私有 runner/fixture TMP 均空；所有 App/UI资源已交还协调者。
