# M17-A065：新的 Codex 计量接线受控本地 I 验证（准备，未运行）

## 原合同和证据边界

- 原 A065 A2.0，R05/R31，F8，层级 U/I/E；四步为实际短任务原 thread/turn 收据、同原操作二次接受和受控异值、unknown/estimate保留、真 App Work/Attempt原来源与汇总。正式既有 DEV76 Claude controlled SDK U/I/E 页面证明、DEV33a/DEV35/DEV41 真实终结/unknown 但实际计量 null；DEV100 明确现行 Codex 计量未接正式预算。本组不重复旧真实根/旧未知，也不补造真实供应商数字、不增加正式整条数。
- 现行冻结 DEV100 `ceca3f6097e3fb1c3aee4df2eeff8b6e143d5a6c81884527910fd56c10181eb3`；公开 DEV100/A065-metering-review/`Codex-A065-metering-seam.md` 和当前已核 0.173.0 actual selected schema `ThreadTokenUsageUpdatedNotification.json` SHA `aba4f6c7e4a19b2b842c08ee793b57000c07dafd57b922ad0d8e7c76609108c2`。无需运行 CLI 重新发现协议。
- 原样本必须 `threadId`, `turnId`, `tokenUsage.last`, `tokenUsage.total`；每个 breakdown 五项必填，`cacheWriteInputTokens` 可缺失。None 是未提供，不补0；`totalTokens` 使用独立计数，不拼接 input/output/cache/reasoning。0.173.0 协议无收费金额/币种、独立usage-id或服务方 final 标记，仅可证观察到的累计端点差额，非全量账单。

## 复用的实际路径和边界

1. `agent-run-service.test.ts:21–99,657–695` 已有 ScriptedInstance + 真实 AgentRunService/SQLite + 原受控 managed transport 及原结束时序。此次 `ControlledCodex` 只提供新的明确 `DriverEvent` 字段：`turn.started.codexUsageStart`、`turn.completed.codexUsageTerminal`（仅已知正常完成）、真实既有 `native` 通知名 `thread/tokenUsage/updated` 及 schema payload；`executable.version=0.173.0`，旧无关 `binding.context_usage` 保持产品路径。无真实 Codex adapter/CLI/process/credential。
2. `plan-service.test.ts:84–160,454–525,907–982,1202–1266` 的正式 Work/Attempt、controlled preconditions、真实 BotAdmissionService + M14Budget 已证模式。新 fixture 仅在独立测试目录创建三独立项目/Work/成员；用生产 createDraft/confirm、submitPlan/launch/control、reserve/beginDispatch/reconcileDelegation；未被验的准备来源与接受委派由明确既有 controlled setup 语义提供。**实际被验的四个 child turn 无手写 native Run/dispatch/start/end、无假入账行**，走真正 AgentRunService.open/dispatch（原可调用 `beforeNativeIssue`）、实际 Run/Binding/Turn/SQLite、真正 issue/budget/admission。有效启动 verifier 只接受本测试 owned scope/identity/fixed model，不冒生产权限，native probe表必须0，供应商和凭据表0。只在测试阶段为原确定终态提供受控排空；未知不释放/续发。
3. 候选的新生产 `recordCodexThreadUsage` 由真实 RunService 的原native callback触发，`dispatchTurn`/`startTurn`/`endTurn` 新 typed marker 由真实 Host 路径产生，不能直接在测试 SQL写 observation/seal/budget。`BotBudgetService.settle` 用真实原 `originalM14TurnTerminal`，source/model/profile与实际发行绑定，不改 native authorization 或资源策略。真实 `turn.codex-usage-observed`, `turn.codex-usage-sealed`, `turn.codex-usage-conflict`, `binding.codex-usage-gap` 按最终候选核字段，已核事务时序。

## 最小固定数值矩阵（全部合成，只证 U/I）

| Scope | 原已发行/实际 controlled host 输入 | 可判预期 |
|---|---|---|
| main A | 同一 fresh actual binding/thread/generation；last11 total11；last12 total23；两帧重复 | 两条真实独立观察、原终态前同事务唯一seal；一次结算tokens23，baseline fresh-zero，计量类型 observed-cumulative-delta，收费/估算/币种null；同原receipt重复幂等。|
| main B | 同原task、Attempt、binding/native thread及generation下一原turn；last4,total27；last3,total30；各重复；旧A末帧再观察 | 两帧正常累计差额7、previousDigest对应 A，2原操作、Work30且各属原Attempt，4观察2seal，不重复最后last或全累计。旧完全重复无冲突/无新增计量。|
| other | 另一独立项目/Work/Attempt和新的fresh原thread；last=5,total=5 | 真实独立计量5，一合法原收据，无跨 Work/同模型泄漏。|
| unresolved | 完全新私有合成输入，已由真正宿主发行/开始，观察9后只有 controlled exit，无正常native terminal marker | 原 M14 turn unknown，预算原operation outcome unknown、tokens/estimate/charge/currency null；原admission按正常 markUnknown 保留，不重新发行或释放业务身份、不冒真实未来完成；无新seal。|
| late | main原A完结后 same exact A不同的下一样本 (last1,total24)，再重复此样本 | 合法保留同原冲突1，不当B帧；原A/B业务terminal、usage_json/digest原样，当前两条依赖计量均待核，knownTokens0 unknown2（unknown不记0金额）；精确原结算同键异值拒、冲突一次。other真实账5、unresolved原unknown均不变。原预算次数2不因失证改变。|

第一/二阶段记录精确 Work/Attempt/Task/Run/Binding/generation及终态/观察/结算原收据；第三阶段保留原账前后sha等值及每一独立scope。所有 controlled carrier 实际测试服务正常关闭；unknown仅在这个自建纯合成逻辑根保留，不打开任何已在外部历史运行的未知根。

## 执行前条件
- 未创建 userData、未实际执行。`base-static-typecheck-first.json` 对旧 DEV100 frozen virtual source 类型检查只有三个尚待新增的字段诊断（即 coordinator 已告知的三项新接口），旧代码/fixture 其它类型已对齐。
- 必须等协调者提供 exact 下一候选源码路径、完整 manifest SHA 并明确冻结后，在新私有 `source/` 复制冻结源，核全部源校验、候选新事件结构/字段及 fixture 真 TS diagnostic=0；然后用 Electron Node ABI 的既有 vitest runner（无真实 App），env -i 私有HOME/XDG/TMP，唯一运行。若实际产品/夹具红停止所有后续动作、完整保留原红和闭态；不旧根重开、不要反复发。真实来源和 E 层仍需另经授权的新确证环境，不能算本次合成通过为正式整条。
