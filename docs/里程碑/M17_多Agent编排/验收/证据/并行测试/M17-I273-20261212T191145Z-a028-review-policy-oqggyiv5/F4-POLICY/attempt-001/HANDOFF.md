# I273 · A028 独立软件复核策略

IES271 实包在原 A71 正常退出。已按确切闭库守卫只读核对，原 V1 结构拒绝、原 V2 `validated` 和相同工作唯一 `preflight-blocked` 原启动回执都保留。正式 Run、执行尝试、节点准入均为 0。首次闭库核证实际见到两版，汇总器原来误假设仅一版的红结果保留。

原驱动向负责人说「每项 access.policyRef 使用真实非空需求引用」，导致 `review.access` 带 `requirement:…`。需求引用能用于审核的当前输入。原生产策略要求审核 access 为 `private-work-documents`、`enforced-read-only`、`paths=[]`、`policyRef='willyou-host-private-documents-v1'`。作者 `implement` 的原审批要求、独立 Git 工作副本、只写 `value.mjs` 且读两份原材料均保持，实时受准策略核验没有变动。

使用原 V2 的有效 schema 文档调用冻结 A71 `NativeDocumentWorkRuntime.supportedPlan`，实得原 `必要软件复核须由独立成员在受准私有范围读取当前 Git 候选`。只替换审核 `policyRef` 的对照在活动和冻结策略门均通过。相似但错的策略、私有审核夹项目路径、可写审核以及让实际作者自己复核均拒绝。实际运行两轮 6/6，只有作用域方法依赖使用最小受控作者能力声明。没有模拟已签发身份或替代整体正式启动。

## A72 接线

1. 从本目录的 `seed-base.mjs` 和 `fixture-receipt.json` 取此次私有合成夹具，项目已初始化。实际工作内容、F4 第一次故意漏交、作者每条独立命令自己的当前读取周期、宿主随后同原 Task 授权补交及止于待独审逻辑均保留。新的策略内容只作为负责人角色说明，真正候选仍由负责人自然生成。`a028-actual-ui.mjs` 在跑真实预检前强制核实该字段，拒绝后留真实原稿及回执。此处没有整份计划自动提交接口。
2. 复制旧真 owner 脚本时按 `/private/tmp/willyou-a028-review-policy.oqggyiv5` 重新核精确物理用户数据及证明根，冷开目标 `owned-node-a028/userData`，Home 仅由协调者经原授权绑定。不要复制登陆资源或旧数据库来冒本轮。`a028-observe.mjs` 保留原 OS 管控工作树根约束，在挂接时确认该根仍属于本轮授权隔离运行环境，若 A72 固定根变化则按实际新路径保全并复验正反。不要执行原固定 A71 owner。
3. 按协调者提供的**确切签名 A72**冻结制品，核新 source/ASAR/main/可执行/manifest、六项原生、实际 CDP 身份和同 App 真 reader/writer。已准备的模块仅接 `packageSerial:'A72'`，拒原 A71 清单及根，也拒原 `userData`。把 owner 的 A71 硬编码及旧 fixture SHA、自己运行目录、项目路径、只读物理查验、`geometry` / host 接口引用按真实新清单替换。确保作者作用域在 A72 未漂移，再按和 A71 相同的正常 UI 记录计划、预检、确认。先用本轮守卫正反预检并留摘要。实际 package 仍未绑定，待协调者提供。
4. IES271 原 V1/V2 和预检拒绝永远保留。该原工作尚未正式派发作者，出现新的隔离 Work 时不可宣称是旧作者 Task 的续投。新实际 Work 一旦派发，后续缺成果授权及补交必须保持本轮这个原 Task、委派、目录、原对象和同 SHA。依次验真实固定 Git 命令成功、原作者正常终态无提交、原授权零动作、同 Task 合法新回合唯一 V1 待独审。不跨入独审 PASS，不重播原业务输入。

当前保留新私有合成仓库和脱敏证据，无本轮 App、模型、端口、账号访问或构建。A028 实包原 Task 补交的正式判据仍待。

```sh
sh /private/tmp/willyou-a028-review-policy.oqggyiv5/reproduce.sh next-local
```

复验以同一私有根的未使用标签保存新一轮，重核原闭库快照、新驱动及守卫，并用 A71 冻结生产代码单 worker 复跑策略。只读共用 Vitest 依赖链接从未复制或修改。
