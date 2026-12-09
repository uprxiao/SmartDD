# A065 Codex 计量可入库集成回归建议（抽取版尚未运行）

- 建议文件 `src/main/core/bots/codex-metering-regression.test.ts`，对应本私有 `driver/codex-metering-regression.test.ts`。约306行，使用项目已有 Vitest / Electron Node ABI，普通执行建议（协调者正式集成后）：
  ```sh
  pnpm test src/main/core/bots/codex-metering-regression.test.ts --pool=forks --maxWorkers=1
  ```
- 从 DEV101 exact 候选的独立、已真实 1/1 通过的受控 I `fixture.test.ts` 抽取；移除绝对验收根/环境变量及大stage转储，使用 `mkdtemp(tmpdir())` 每次全新独立合成根，关闭自己创建的 Host/DB，成功仅回收本次合成文件，失败保留本次根诊断，绝不恢复其未知业务。不引入外部网络、原生CLI、账号、凭证、实际资格或真实项目操作。
- 保留实际 `AgentRunService`/`AgentStore` 通知、真实 `M14ManagedTurnBudget` + `BotBudgetService` + `BotAdmissionService` 原准入/发行/结算路径。前置三独立 Work/Attempt 的准备与 accepted delegation 是明确本地受控的既有 fixture 语义；有效启动载体仅可针对本测试已知托管静态数据，无真实原生、无外部工具和权限扩张。此测试不声称实际 Bot 执行交付，不能真 App 打开这些合成根。
- 验证 0.173.0 exact 结构、fresh 11/23 两帧、同 thread/gen next 27/30 两帧、各完全重复；原 23/7、原Work30；原样本 counters 与 `cacheWriteInputTokens:null`、真实对应的原 ready/dispatch/start/observe/seal/end 顺序、subscriber 在终态看得到原 seal，严格同 task/run/binding/nativeThread/generation/model/effort/profile/operation/attempt；原 B seal previous 引用原 A；独立 Work 5；合成独立未完成原回合 unknown/null 并保持原身份；late 原 A 新竞争值只一次，A/B 当前依赖失证、旧储存原收据不变，同原 budget settle 冲突一次不增加发行，独立 Work 与 unknown 不变。所有真实收费/金额限仍不可核。
- 抽取版只做冻结 source 的 virtual TypeScript semantic + noUnusedLocals 检查（0 diagnostics），未运行、未纳入共同源；协调者接入后需用常规 runner 实际重跑。原独立实际通过的长 fixture 与三个实际阶段和闭库证书另在本批安全 whitelist。不可把 E2/实际本地 I 与抽取实际执行混淆。
- 原正式 A065 仍部分：真实获准 Codex 或适用 driver 的同源实际非空报告用量及真 App E（源/原 Work/Attempt）未验证，不拿固定数值/真实宿主回合数/累计估算冒真实供应账单。
