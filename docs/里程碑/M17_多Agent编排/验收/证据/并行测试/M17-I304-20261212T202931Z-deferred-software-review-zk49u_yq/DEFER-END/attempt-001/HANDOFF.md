# M17-I304 · A043 延期终验生产合同复核

**A043 维持部分。** 冻结包没有接通原独立、硬只读 QA 的合法延期终验链。源码复核也发现作者侧缺生产延期签发器。两处相互独立。现有真实 Git 和历史 D22 的全量运行证据继续有效于原记录范围。

## 终验 QA 准入矛盾

1. `plan-validation.ts:324–373` 要求计划中确无已属本票、当前依赖票或无人负责的文件缺项，保留本票独立自测和集成前独审。最终 QA 必须等集成、实领当前合并版本、是独立成员、收齐原延期 AC、产出 `test-report/test-evidence`。其中 364 行无条件拒 `private-work-documents`，对 `isolated-worktree` 则要求 `write`。
2. `native-document-work.ts:133–177` 只有 `document.checks` 中合格软件复核会进入 `softwareReviewers`，条件是已准私有资料范围、`enforced-read-only`、没有写路径和实际独立成员。`defer.final` 自己无法使 QA 验证受支持。`shared-directory` 的确切已提交文件只读策略可过工作区门，却在 `taskContract` 拒以真实软件验证为唯一证据的最终键。即使有 `document.checks`，同一共享策略仍被软件复核的私有范围条件拒绝。生产首次预检、已受理状态和修订路径都调用 `supportedPlan`（268、358、549）。
3. 在最终键填报告正文的 `documentCheck` 会通过纯文档门，但 `software-verification-manifest.ts:90–104` 明确要求最终键为 `!defer && !documentCheck`、配方 AC 与实际编号完全一致，`python-observer` 两轮。`quality-service.ts:594–611` 只消费同准确当前 Git 版本产生的 `actual-test` 或 `final-integration-test`。额外的报告正文检查可使用独立键，继续不能满足真正最终键。

现有 `plan-service.test.ts:448–505` 的批准测试用受控 preflight proof 和原位探测替身，`deferredPlan:941` 的 fixture 目录策略也非生产 allowlist。既有 `3546` 四支真实 Git/SQLite 验证故意使用受控语义签发，覆盖自己的合同；本轮对照同时走冻结的三个原准入片段，11 个合成输入全部产生所断言的结果，未启动 App，也未用这些输入冒正式原生通过。

### 最小修复和验证

- 计划层为已有 `willyou-host-private-documents-v1` 的 `enforced-read-only`、无路径、无实现及集成产物的验证者接通 `defer.final`。维持独立身份、真实集成和精确输入、原报告及 AC 判据。停用角色与写或 `read-intent` 守卫继续具备明确定向覆盖；原历史受控共享合同如需兼容可仍由原相应适配器服务，无需给它新私有权限。
- Native 层由当前 plan 的 `botPlanDeferredFinalTests` 生成逐验证节点、逐最终键的权威集成绑定。在 `taskContract` 仅对上述合法只读范围、确切同结点与验证键认可以软件终验提供证据。普通检查仍要有可执行 documentCheck 或原有授权能力，`documentCheck` 与同一最终键互斥，单独报告正文检查继续可用。启动和每次读取当前计划均核相同合同。
- 保持现有 `SoftwareVerificationManifest.bind` 和 `SoftwareVerificationApprovals.checkPlanContract/preflight` 对原确认、计划/成员/修订/角色/完整 AC、实际验证脚本与容器的双重批准（源文件 90–113、110–163 和 175–205）。既有 `wy_work_verify_software`、原收据与报告读取仍经 `host-tools.ts:313–326`、`NativeDocumentWorkRuntime.context.authorize:515–530`，由当前尝试和获准配方授权。`SoftwareEvidenceAuthority:113–154` 和 `quality-service.ts:306–330` 已有精确当前集成 SHA、原任务、同尝试的领取输入、一条合法独立验证者权限及读取范围。候选/观察器继续在宿主受控副本里跑，QA 不需要获项目写、原生 shell 或原库宽读权限；QA 自己的报告、回执和最终交付仍走原各自入口。批准正确前提下无需新增实包工具或扩大权限。
- 定向 I 首先让一份真实结构的候选经 PlanService、真实 manifest/审批和生产 NativeDocumentWorkRuntime，加入缺配方、写或 read-intent、同作者/同集成人、错误 input ref、当前 SHA 变化、漏一 AC、同键假报告、未绑定额外验证键的反证。允许正常 `test-report`，在宿主未实收结果或报告失败/未知时保持 Gate 原状态，正确同版收据和完整 28 AC 才允许终验完成。再按原 A043 跑新隔离 Storage、独审和完整正式 F2；历史 D22 的全量结果只能作对照。

## 独立第二阻断 · 原票延期证据无生产签发

`index.ts:324` 已挂 `M14GitInputAuthority.verifyMissing`，后者 `442–464` 同时检查当前实现对象和真实物理工作树中的精确缺文件，拒绝实际存在、越界和符号链接。`evidence-service.ts:66–86` 只消费由 authority 真实产生的完整 `validation-deferred`，在其后才调用 `verifyMissing`。

`index.ts:386` 的生产组合中，M14 原始工具证在 `m14-evidence-authority.ts:70–73` 只签 `other`。`software-evidence-authority.ts:380–399` 只签批准配方的 `author-self-test/actual-test/final-integration-test`。独立代码审核及文档验收有自己的种类。`native-qualification.ts:241–244` 的 fallback 需真实 Native runtime `evidence` 实现，此包没有。全 frozen `src` 的 `validation-deferred` 产地查询只发现 schema、消费点和测试夹具。当前真实作者可以有实际原生操作及物理缺件事实，生产仍无法把这两者核为 `DEFERRED`。旧 I 级 `plan-service.test.ts:3586–3603` 使用 `f.record` 独立注入语义，区别真实缺件 I 与正式签发。

补一个只对原合格作者、同原 Attempt、已封存当前实现、冻结的确切非前置未来依赖可用的宿主签发路径。签发前重新验证实际票级运行来源、完整原收据和物理缺项。写入可留存、可重核、同键幂等的 `validation-deferred`；独立自测与必要代码审查仍需通过，历史 FAIL/未知不能折叠进延期。用生产 authority 跑正向和真实存在/同名符号链接/缺本票、前置、无人负责文件/错版或原运行不完整的负向。最终 QA 使用同一原集成当前 SHA，不回填本票 AC PASS。

只读对照入口 `node /private/tmp/willyou-deferred-software-review.zk49u_yq/verify-frozen.mjs`。`source-check.json` 保留各冻结源散列、实际条件输出和签发路径核查。开始时本地检查器误指代码审核源名，已改用生产装配中的 `code-review-evidence.ts` 后独立重跑，退出 0。无正式条目更新。
