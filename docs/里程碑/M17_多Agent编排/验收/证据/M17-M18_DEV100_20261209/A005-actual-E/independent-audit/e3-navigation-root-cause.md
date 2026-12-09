# A005 E3 原唯一外围导航红：已经停止，不重试

## 原事实、证据边界

新独立 `DEV99-A005-fresh-inert-card-c04T9F` 的实际驱动 SHA `2753bfe2d3433d4da9f987026e16f15c33677e9ca1266d0a180c74535c1519f9`。实际一次 App 启动、合法未测试配置保存、一次真实 Model Hub `wy_ping` 联系验证 HTTP 200 并持久保存已验证模型；实际创建本轮独立合法 Provider/Profile/Project/Team/唯一自建成员。随后在步骤02导航观察失败，未进行原生资格点击/发行、群普通问答、需求/预检/受理或任何业务 Input。relay 没有拒绝或未知，只有已知 connectivity 1 次；本轮 E3 不能为上一轮 inline-system 资格协议闭合增加真实正向。保持 A005 partial，不重开本根或任何旧根。

原实际 [独立 WAL-inclusive 审计](e3-independent-closed-red.json) SHA `1c4e8389fe215de1dd0f5db8d6ffde54f33f8fec31d8bc5ba5fb0098e18c07e4`：App PID1171、relay PID295 物理 stopped；本应用原正常退出未证明（原正常等待超时、原 `exit` 为 null，保留），原主库及真实非空 WAL/SHM 保全。原物理协调者收据 SHA `7f7e12200d097524ea2c8303793ff7562d3f48a03714321d3b08149d009d0013`。独立只读已用获准的三个同哈希私有副本核实际 WAL 层，170 表、31零保护、38/38 lease released、0active activities、完整性/FK通过；原3件/原result/relay/marker及物理收据前后哈希完全一致。本次没有打开原SQLite，也不把副本当原库、没有清除或 checkpoint 原WAL、没有读取 native 日志或凭据文件。副本数据严格不归档。

## 确切导航根因

1. 冻结测试驱动 `run-a005-e.mjs:126`：生产服务前置完成后，为在真实 renderer 中查看刚创建的项目/成员而唯一执行 `Page.reload`。随后调用 `app.waitFor(Boolean(window.electronAPI && nav-settings), {navigation:true})`，然后直接 `goProjectBots`。
2. 正式保护 `run-a005-e.mjs:57` 首先核真实本轮物理根、原 App 子进程 PID/birth、原 `Target.getTargetInfo.targetId`；紧接着**必须严格等于原已冻结打包 App canonical URL**。`click` 在尝试 DOM 控件或 `Input` 之前先调用 `guard()`（L60）。本轮实际 `AssertionError` 是该准确 URL 比较：actual 空字符串 `''`，expected `file:///private/tmp/willyou-bot-development.g3HVpS/DEV99-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html`，因此停止时尚未发被验收操作。
3. 现有公开 `scripts/lib/electron-harness.mjs` SHA `4038a1063125c5c906b3da66780cb7d60494d3d5122c968c9e942caba7b3df69`，`waitFor` L201–274 的 `navigation:true` 仅对已明确的 Runtime.evaluate execution-context 变化做同原 page/CDP websocket/alive 的再观察；条件为真就返回。它不等待本轮新主 frame loader、准确目标 URL 的重新建立或稳定 loaded DOM。`Page.reload` 请求回复也不是已经完成导航的证据。此处是外围缺少“导航之后本目标重新安全可观察”的显式门，而非应降低 Input 的安全身份要求。
4. 能证明同原 `targetId` 比较已先执行成功、随后 URL 暂空；**不能**额外断言条件读的是旧 DOM、具体新 main loader 或 new default execution context（本轮未记录该时序）。无需猜测 Electron 产品故障或修改生产源码。本轮原严格停是正确执行保护，不重试。

## 仅未来独立正常场景的可行设计（本轮不写、不运行新驱动）

- 先评估是否需要 reload：已有正常 renderer 导航若实际可见新生成的明确项目，则直接按已有严格 `guard` 观察原页面，无需此辅助刷新；不猜测缓存已刷新。若必须 reload，先用原现有严格守卫核 App 子进程出生、exe、HOME/userData、原 targetId/type/page expected canonical URL。
- 在**唯一**合法 reload 前，用同一个已绑定的 CDP 会话订阅正常只读 Page/Runtime 导航观察，保存原 main frame id/loader id 和观测时序；不另连浏览器、重附或改 URL 身份。然后只发一次原实际 Page.reload。由 `Page.frameNavigated` 的同原主 frame、真实新 loader 与对应 canonical file URL，以及已观察到的 `loaded`/默认 context 建立状态来确定该次导航确已发生。不把 `document` 一次存在或工具成功回复当导航完成。
- 导航期间若同原 targetId/type、同 App PID/birth 仍可真实核而其 URL 暂空，只允许有界**只读**状态等待：不发送 Input/业务RPC、不会再次 reload、不改 DOM/store、不重附另目标。任何非空却不同的 URL、target id/type变化、进程身份/范围变化、真正目标销毁或不能确认原身份，立即停，不把它当普通导航暂态。
- 允许恢复原业务 UI 操作前，必须从同原绑定重新取得本轮新主frame、精确 expected canonical URL、只读 `location.href` 同 URL、`document.readyState==='complete'`、实际页面原导航控件与至少两次稳定身份观察；不在空 URL 状态通过 `guard()`。之后按现行每次 real CDP Input 的完整严格身份、布局、遮挡、回执保护执行，完全保留原强断言；该等待不会赋予任何业务、项目、供应商或原生权限。
- 没有新 navigation/loader可靠证据或超时即保留原失败，不再次 reload 或续发未知动作。建议未来仅以新自主私有良性场景验证一次，先用真实事件/当前实际 driver 基础检查：同 target 空→预期 URL可等待且不输入、非空错 URL与新 target 必须立即停、正确稳定后原 `guard`才允许输入。此次目标已明确停止，不在 E3 或旧根实现/尝试。
