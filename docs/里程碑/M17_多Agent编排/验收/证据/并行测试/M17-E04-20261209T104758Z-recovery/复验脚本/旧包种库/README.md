# M17-A059 原合同核对与独立新种库

基线 `feature/0.1.8`、`8acea80a7f27a85499dd20c9b18f88c815c0c067`。当前包使用协调者提供的实际 native process identity helper。种库试验 1/1 通过，124 条按过滤未执行。此处只生成隔离合成数据并做开包前只读复核。真实界面和系统操作由协调者分别执行。

## 既有记录

- DEV09 原分步骤及 `private-test-only.patch` 的 A059 已在受控宿主完整构造 X 成果和原 B 待复核、Y 原已发、Z 同成员待派发。新进程／SIGKILL 未发生。其 `control.canContinue` 是可控授权，故受控继续成功不能证明今天实际宿主同场景可继续。真实 FIFO Native 和业务交付也未发生。
- DEV35 在同一隔离真实 App 重开保留原 reviewer UNKNOWN 和旧预算，因驱动对结果通知计数要求过严，页面路径未执行。原唯一新增通知仍 accepted/queued，无 native run 或预算动作。
- DEV36a 实际完成旧独立物理占用释放，原业务与预算 UNKNOWN 仍保留，两次隔离 App 正常退出。后继页面可见“等待继续”，驱动在必要按钮前可跳过的“成员”标签出现 CDP mouse event timeout，实际继续点击未发生。
- DEV37 证明同真实旧 Work 两次重开后原业务记录和节点版本不再漂移。自己的任务详情驱动已实际完成当前真实项目团队侧栏入口、“工作信息”折叠与关联真实页面读证。该轮无该 Work 继续结果。

## 当前包实际 UI 与宿主判定

1. 绑定本轮包、原 ChildProcess 的 PID 和出生 token、独立 HOME/userData、renderer target 与 URL。入口 `[data-testid="nav-home"]` 后点 `[data-testid="sidebar-project"][data-project-id="project"] [data-testid="sidebar-project-team"]`。核 `[data-testid="bot-group"]` 以及 `.wy-bot-work-detail h2` 精确标题 `A059 隔离恢复 · 当前三态合成前置`。
2. `work-group.tsx:578,598` 的 `button[aria-label="工作信息"]` 先展开并以 `aria-expanded=true` 复核。选中标签“控制原因（真实宿主决策）”的 input，经 CDP 页面输入，确认该输入值及同一控制卡内精确“继续”按钮可用。项目与团队存档、Work 结束会隐藏按钮，空原因或原执行故障待用户授权会禁用。成员／任务标签可另录，继续控件不依赖它们。
3. 点页面按钮，作用入口是 `botControls.decide`，实际传入当前 WorkRun、版本、原因和新请求键。当前 `BotHostWorkRuntime.canContinue` 在 `work-runtime.ts:158–166` 先核同 Run 活跃 UNKNOWN，再核已物理释放但业务仍 UNKNOWN；两者都先于正常 native continuation grant。种库预期第一条错误“原成员占用待按原键核实，不能续发”。从 `work-control.ts:75–95` 可见此失败早于 run/version 写入、用户决定保存和排队唤醒。
4. 继续合法时，须有 `native-document-work.ts:466–470` 读取的当前授予、冻结计划、真实负责人、合格 Profile 与预算。宿主在实际用户决定进入 running 后才生成唯一 `bot-continue:<decisionId>` 系统输入，优先唤醒安全重挂的同 accepted 原回合。真实 A059 完整链仍需实际 X/B/Y/Z 同时在场、精确私有宿主异常、同包重启和实际 native/queue 收口。若 Y 业务和预算仍未知，当前产品策略明确拒绝同一 Work 继续；真实原键结论或用户确认契约变化是另一路前置。

## 新种库与开包前实证

`seed/seed.json` 为单一 schema，`evidence/seed-before-app.json` 是其开包前静态复制。两者记录当前唯一 Work ID、Run ID、团队及角色、DOM 定位、启动后期望和完整原关系。数据库独立于此前一切试验，`userData/bot-content` 和 `userData/bot-work-content` 使用当前包路径。实际 SQLite／内容存储具备 X 当前原 markdown、独立宿主 literal 验证 PASS、B 待审；Y 唯一旧 active/claimed 原回合，Z accepted/queued，同一成员与同一 WorkRun，原 FIFO 序位与正文保留。Y 的进程出生身份明确留空，避免把测试 seed worker 当实际原生子进程发信号。旧业务宿主的 PID／出生身份来自实际种库 worker，本轮当前包的 helper 已确认该身份停止，旧 epoch 无伪造绑定。独立 SQLite mode=ro/immutable 复核通过且字节哈希前后一致。种库进程已退出。此前四次实际失败均为私有夹具构造或判定错误，保留失败日志，避免与目标宿主的实际结果混合。

本轮未产生真实 Y Native、原宿主故障或业务交付。此种库的 App 点击只可归受控 E 对照。
