# A100 / B076 实际普通 Bug 复验

沿用 [R468 签名补丁及启动证据](../M17-UIE468-20261213T152900Z-original-lead-and-future-off/README.md)。

**A100、B076 均已通过原 A2.0 正式验收。** 原 QA 对 `145b27df` 出具独立通过判决，实测和本人报告分别核验并登记。原负责人收到 QA 结果后在同一 Work 申请正式交付，宿主核对原请求、当前判决及真实原生回合安全释放，登记唯一验收交付。B076 同一 Work 的缺证拒绝也已独立复核。三个隔离软件报告及相关基线相同的 U/I 回归按各自层级存证。

[最终分层结论](a100-b076-real-off/attempt-007/result.json) · [原交付回执](a100-b076-real-off/attempt-007/original-lead-receipts.json) · [独立核对](a100-b076-real-off/attempt-007/independent-cross-check.json) · [校验清单](a100-b076-real-off/attempt-007/manifest.json)

# 旧实例正常退出，新签包正式复验开始

旧 A101 已认可原生正常退出。原独立调试进程退出后，旧 App 及双监听都停止。旧数据库和 WAL 保持，SQLite 以只读方式校验并复备份。R468 用新数据库和原获准测试订阅启动，已定位精确测试页面，发出原生读取资格请求。随后通过真实群表单录入需求并确认，准备好的合成 JSON 配方作为测试文件夹具传入。实际任务受理与完整结果另验。

[实际结果](a100-b076-real-off/attempt-001/result.json) · [清理回执](a100-b076-real-off/attempt-001/cleanup.json) · [校验清单](a100-b076-real-off/attempt-001/manifest.json)

## 实际读写资格和原 Work 受理

同一签名包取得实际读取与写入资格。负责人在同一原生回合内修正计划结构、写策略和验收覆盖问题，第四版验证通过。原规划完成并排空，真实群页面预检和确认启动完成，原 Work 唯一正式受理。隔离应用继续执行原 QA 复现。最终独立判决、缺证交付拒绝和原负责人正式交付继续按原用例取证。

[实际受理](a100-b076-real-off/attempt-002/result.json) · [真实群页面](a100-b076-real-off/attempt-002/real-work-accepted.png) · [原库只读确认](a100-b076-real-off/attempt-002/exact-read-only-status.json) · [校验清单](a100-b076-real-off/attempt-002/manifest.json)

## 原 QA 复现与原作者修复自测

原 QA 实测冻结旧版，金级错误返回 `legacy-gold`，普通订单仍返回 `standard`。原作者提交 `145b27df`，Git 差异仅涉及 `src/label.mjs`。原作者在同一回合验证新提交并登记实测输出 `gold` 与 `standard`。两个软件报告均已核对存储原件和原始输出。独立核覆盖、正式 QA 判决与交付仍在执行。

[原提交差异](a100-b076-real-off/attempt-003/current-git-diff.json) · [旧版复现与作者自测](a100-b076-real-off/attempt-003/actual-software-outcomes.json) · [校验清单](a100-b076-real-off/attempt-003/manifest.json)

## 产品独立核验和实现审不适用

独立产品核实当前提交的五项影响和两项用例覆盖，正式给出覆盖通过。产品报告核验也已独立登记，原生回合完成并安全释放。当前宿主按冻结的 OFF 规则登记实现审 `NOT_REQUIRED`，独立代码评审派发为零。原 QA 的新版实测、判决和交付继续取证。

[实际结果](a100-b076-real-off/attempt-004/result.json) · [影响、覆盖和门状态](a100-b076-real-off/attempt-004/product-and-quality-checkpoint.json) · [校验清单](a100-b076-real-off/attempt-004/manifest.json)

## B076 缺少当前 QA 证据时的真实拒绝

独立产品门通过并安全收尾后，原负责人在实际原生回合申请交付。宿主拒绝该请求。按拒绝时点核对，当时同一修复版没有独立 QA 的通过判决，尚无已受理或已验收的交付事件。后续正式 QA 和交付使用各自的新回执。

[原拒绝及同版门状态](a100-b076-real-off/attempt-005/result.json) · [校验清单](a100-b076-real-off/attempt-005/manifest.json)

## 成果页状态和原 QA 新版实测

在本轮真实成果页面打开当前实现产物，界面显示独立实现审「不适用」。同一原 QA 实际测试 `145b27df`，确认金级返回 `gold`、普通订单返回 `standard`。本轮三份软件报告均逐字节核对，执行使用 macOS 原生隔离，独立测试结果与作者自测分账。当前仍待 QA 本人报告核验、正式判决与负责人交付。

[实包控件和状态](a100-b076-real-off/attempt-006/sealed-implementation-ui.json) · [成果页面视口](a100-b076-real-off/attempt-006/actual-artifacts-viewport.png) · [新版原 QA 软件证明](a100-b076-real-off/attempt-006/qa-current-implementation-raw-software-proof.json) · [当前分层校验](a100-b076-real-off/attempt-006/layers-source-and-isolation-check.json) · [校验清单](a100-b076-real-off/attempt-006/manifest.json)

## B077 团队规则编辑授权

集成层通过实际注册的保存处理器核对未获授权事件。拒绝前后规则和历史相同，有权控制成功新增修订。同文件 15 项都通过。另一轮测试框架的 Electron 原生 ABI 与工作树的 SQLite 模块不匹配，改用与现有模块匹配的 Node 复验。B077 的实际独立复审和交付继续取证。[集成结果](b077-rule-guard/attempt-001/result.json) · [校验清单](b077-rule-guard/attempt-001/manifest.json)
