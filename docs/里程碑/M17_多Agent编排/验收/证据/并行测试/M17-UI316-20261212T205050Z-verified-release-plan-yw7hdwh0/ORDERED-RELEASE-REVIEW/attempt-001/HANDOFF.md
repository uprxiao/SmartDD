# M17-UI316 · A75 集成版独立审核前置

用 A74+I305+I313 原输入冻结源码，单 worker 离线跑完 3 项测试，实际退出 0。没有 App、外部模型、端口或实际原生会话。原 A73 已真实发生的无序同写与范围外计划拒绝继续使用其原归档，均核原散列与零 child。当前 A75 只提交首轮合法计划。

## 正负证据

- `01-plan.json`：生产 `validateBotPlan`、`NativeDocumentWorkRuntime.supportedPlan`、真实 `SoftwareVerificationManifest` 和 `SoftwareVerificationApprovals.checkPlanContract` 接受 8 节点、7 位不同成员、4 个准确独审及原不变四份自验配方。已读策略限定 `willyou-host-private-documents-v1`、`enforced-read-only`、无路径；审核任务自己的 documentCheck 仍必需。缺任一审核、同一集成人自审、错版目标、后票早入、漏审核报告依赖、无序同写、越界、错误策略或 read-intent 复验拒绝。初测旧文案与新 I313 精确诊断不符，保留 phase1 失败后修测试断言。
- `02-git-sqlite.json`：新私有 Git 和 SQLite 实测主项目保留原 HEAD、索引/文件字节、暂存/未暂存/未跟踪三状态，四个隔离真实分支顺序写同一路径。生产 M14 候选权威拒绝旧基线和超出约定路径。此次合并属于小型夹具 Git，真实宿主集成工具仍留实包。
- `03-host-gate.json`：保留生产 `reviewOrigin`、`BotContextRuntime.hostReviewAllowed`、`dependencyReady` 和 `codeReviewDimensions`。本机私有 SQLite 用两个独立集成版本核真实消费行；使用受控来源、终态、资质和质量上游投影。终态或消费缺、原资质撤回皆零合格自动意图。合法 B2 对每个精确当前版本的审核可准入；错误成员、错误版本及未实际领取拒。审核报告任务完成但集成同版门未通过时后票仍不能领；精确原同版审核与质量就绪后，后票和集成才能通过。该组没有送出主机原生操作，亦未把控制数据算为真实 B2 审核。
- `06-original-reject-archive-links.json`：已核 A73 IES295 两个实际原拒绝及各自零副作用。保留原文件与原判据，A75 的 `--live` 不再发两个坏请求。

## 实包入口

新签名 App/清单落地并由协调者持有唯一资源后执行以下命令，实包配置以实际清单 SHA 为准。

```sh
WILLYOU_RELEASE_FIXTURE_PACKAGE=/private/tmp/willyou-reviewed-integration-build.qb5t2j_q \
WILLYOU_RELEASE_FIXTURE_MANIFEST_SHA=<A75_MANIFEST_SHA256> \
node /private/tmp/willyou-verified-release-plan.yw7hdwh0/owner-a75.mjs --live
```

`--offline` 可以用同两个变量核 A75 包及七个关键生产文件实际散列，无包变量只核 A74 作为轻量工具的可用性和本次驱动。App 将重建独立项目、数据库、团队和读取／写入资格，只沿既有测试授权 enrollment 路径。原两套拒绝证据属于 A73。首轮负责人自然产出实际计划，同回合可有多版，等待原回合完成及释放后核最后有效稿，旧中间状态保留；不发补充指令。经准确四份配方、真实所有预检门及用户既有授权流程进入原 Work。B1/D 仍分别审核两个作者。两次集成都由原 L 正常委派 I，I 自验、安全终态及原结果实际消费后，宿主负责排 B2。B2 对两个各自的集成版本进行独立审核并保留实际 diff 读取凭证、同版报告引用、双维观察和收尾。第一份 B2 报告与集成版都必须是后作者实际领取输入，后实际派发序号须大于第一审核终态/资源释放；第二 B2 同版证据须先于最终交付。保持主项目初始四份物理字节/索引/目录身份和 Git HEAD。

已测本地命令 `/bin/sh /private/tmp/willyou-verified-release-plan.yw7hdwh0/run-offline.sh final`（需新的标签复跑以保留原证）。`node --check`、公共 CDP 表达式检查及 8 条动态表达式均成功。`driver.patch` 对照 A73 可重用部分，完整可执行源同目录。当前实包的新角色资格、真实 B2 全量收据及 F1 双执行器仍待。A037 的 F2 样本范围仍需原用例单独补足，未新增任何正式通过。
