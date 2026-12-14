# A101 / B077 同一团队真实独审复验

同一 R468 签名包继续运行，前一独立 Work 的 [A100/B076 正式交付](../M17-E469-20261213T154415Z-r468-a100-real-off/README.md) 已核。团队工作规则先切 ON，未选独立评审时保存被拒，原修订保持。指定同一团队、与作者和 QA 独立的成员后，仅为后续工作保存修订 R3。A100 的原 OFF 工作仍保留冻结 R2 与原交付。

已登记两个不同的合成 Git 工作目录。第一次 ON Work 从同一长期群的真实表单保存独立需求，并确认精确版本。负责人实际规划在途。原冻结 ON、首版失败与独立返工复审、实际 QA、正式交付和后续新 Work 正式冻结 OFF 继续查证。

[ON 规则与冻结旧工作](a101-b077-same-team/attempt-001/on-rule-revision.json) · [缺指定成员拒绝](a101-b077-same-team/attempt-001/on-unbound-reviewer-error.png) · [新需求确认](a101-b077-same-team/attempt-001/on-confirmed-exact-card.png) · [校验清单](a101-b077-same-team/attempt-001/manifest.json)

## 保留原候选并接续同一负责人

V2 通过宿主的候选结构校验，实包验收核对发现它将缺陷、用例、实现和报告的成果类型统写成 `document`，与本次已经确认的隔离试验合同不符。验收驱动停在预检前，保留原候选与回执。通过同一 Work 的真实群回复补充成果类型和验证键的修订说明，实际由同一个原负责人会话接受新回合。

[原 V2 差异](a101-b077-same-team/attempt-002/retained-candidate-check.json) · [同一 Work 真实回复回执](a101-b077-same-team/attempt-002/same-work-original-reply-receipt.json) · [校验清单](a101-b077-same-team/attempt-002/manifest.json)

## V3 启动预检和同 Work 接续

同一负责人提交 V3，成果类型通过本轮断言。实际按下「运行启动预检」后，宿主保存拒绝回执，正式 Run 为空。原版复现计划使用对缺陷文档的验证，冻结的独立 QA 配方要求对 AC1 与 AC2 执行实际软件验证。原负责人已在同一 Work 接收针对该验证键的新群回复，原候选及原拒绝回执继续保留。

[实际拒绝与验证键](a101-b077-same-team/attempt-003/v3-rejected-preflight.json) · [同一 Work 新回复回执](a101-b077-same-team/attempt-003/same-work-software-check-reply.json) · [校验清单](a101-b077-same-team/attempt-003/manifest.json)

## 原拒绝回执重试后正式受理

同一负责人在原会话提交 V4，原版复现改用冻结配方的软件验证键 check 并覆盖 AC1、AC2。实际按下「按原拒绝收据重新预检」，原 V3 拒绝回执保留；新回执进入已准备。按下「确认启动」后，本 Work 正式受理并冻结团队规则 R3 与指定独立评审。原版复现、首版独立审核、返工和交付继续取证。

[受理与冻结核对](a101-b077-same-team/attempt-004/accepted-frozen-work.json) · [真实受理页面](a101-b077-same-team/attempt-004/on-accepted-actual-frozen-work.png) · [校验清单](a101-b077-same-team/attempt-004/manifest.json)

## 原 QA 已完成原版复现

原 QA 的实际只读回合对冻结原 Git 执行了两条已确认的配方。AC1 确认 gold 返回错误的 legacy-gold，AC2 对照确认 standard 未受影响。复现报告原件、验收编号、原回合和字节摘要复核一致。该 QA 已提交本 Work 的缺陷与用例版本，并安全结束、释放原生准入。用例的独立业务覆盖、研发与独立评审、正式复测及交付继续验收。

[实际复现和安全放槽](a101-b077-same-team/attempt-005/original-qa-baseline.json) · [校验清单](a101-b077-same-team/attempt-005/manifest.json)

## 初次研发尝试在正式发行前失败

正式派发的研发原回合在载体启动后、作者执行器准备时因已锁定工具链缺包清单而明确未发行。原回合保存 OPEN_FAILED，空闲载体仍在线，原准入仍被占用。用本机缓存的已锁定官方包恢复清单，核对清单和原二进制 SHA-256。独立回归复现了残留载体，修正后运行服务 68 项通过。修正包的实际退出、原准入释放和后续真实协作仍需复验。

[原失败与恢复](a101-b077-same-team/attempt-006/actual-author-startup-failure.json) · [红绿复验](a101-b077-same-team/attempt-006/author-startup-regression.json) · [校验清单](a101-b077-same-team/attempt-006/manifest.json)

## 受控负例和物理层并行补验

冻结源的本机复验补齐错评审、旧版 PASS、缺必要维度、未安全结束和当版 BLOCKED 的终验阻断，并重跑规则编辑授权。独立物理 Git 版本、配方、执行隔离和错配 Git tree 另有实际运行结果。证据范围是受控服务和独立系统试验。

[分层检查](a101-b077-same-team/attempt-007/checks.json) · [当版受阻](a101-b077-same-team/attempt-007/blocked-current-qa.json) · [独立物理报告](a101-b077-same-team/attempt-007/isolated-physical-controls.json) · [校验清单](a101-b077-same-team/attempt-007/manifest.json)

## 收尾修正的签名包

新包重新编译主进程并逐字节验证未变的已签名渲染资源。原生依赖检查通过，实际隔离 App 启动后无活动任务，随后正常退出。另有八项相关运行时回归通过。空账号启动证据仅用于新包和环境核对，真实研发发行与独立评审仍需继续。

[签名包、启动及正常退出](a101-b077-same-team/attempt-008/signed-app-startup.json) · [校验清单](a101-b077-same-team/attempt-008/manifest.json)

## R471 同项目复核成员与异项目隔离

在 R471 新签名隔离 App 中，通过真实工作规则界面试存空绑定、核对四个本团队候选及四个异项目成员全部排除，再选择本团队仍未绑定本机模型的成员。规则保存新修订并保留缺资格诊断，正式 Run 和准入仍为零。实际缺资格的正式启动预检继续单列。无账号对照 App 已正常退出。原 R468 独立实例收到正常退出请求，系统前台当前不可用，原数据和等候确认的现场已保留。

[真实配置与正常退出](a101-b077-same-team/attempt-009/actual-rule-config.json) · [原实例退出观察](a101-b077-same-team/attempt-009/retained-r468-owner.json) · [校验清单](a101-b077-same-team/attempt-009/manifest.json)

同一个 R471 对照数据库第一次正常退出后重新打开，核对原规则修订、原指定成员、待绑定模型诊断及异项目候选排除均持续有效。第二个测试进程正常退出。

[真实冷开复验](a101-b077-same-team/attempt-010/same-rule-cold-reopen.json) · [校验清单](a101-b077-same-team/attempt-010/manifest.json)
