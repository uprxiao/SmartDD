# I278 · M17-A029 与 M18-B037

使用冻结 A72 签名包。制品清单 SHA256 为 `9ce2c79b8e87e310ec8379df91d89f16556f94d48c63597036e9654f099196c6`，ASAR 为 `abc432d415b4451f75d53ace63e1fedee56f02d18467d6271e4554d7a9a9d9d7`，主进程包为 `5c1054ad6c8848e68607f3f9dabcf70dc96e5c15021f4b5f9c301d7454eee2e5`。

## 新隔离实包入口

仅持有当前 UI 时段的协调者运行。先在本目录离线检查，再启动唯一新的隔离 App。要求经过正常产品界面实际确认已有独立 Codex 测试订阅的读资格。P1/P2 使用两份独立 Git 仓库和不同原文件。旧用例、旧 Work、旧身份缓存及其他 App 实例不承接本轮输入。

```sh
node /private/tmp/willyou-frozen-review-a72.4fe5285k/owner-a72.mjs --offline
node /private/tmp/willyou-frozen-review-a72.4fe5285k/verify-offline.mjs
node /private/tmp/willyou-frozen-review-a72.4fe5285k/verify-progress.mjs
node /private/tmp/willyou-frozen-review-a72.4fe5285k/owner-a72.mjs --live
```

- 正式操作来自后台绑定 PID、启动出生时间、文件系统身份及单一 WebContents 的真实 UI。P1/P2 项目通过界面创建。隔离团队既有配置、原普通对照任务和 P2 独立草稿走明确列出的夹具接口，且在 P1 正式业务前关掉写入夹具。A→B 与 B→C 按团队具体实例冻结。
- P1 通过新 Work 界面输入需求、选择原工作目录、上传同一合成规格、保存、确认、正常请求自然计划、运行预检和正式确认启动。规格使用真实界面原生文件区域一次 CDP 文件拖放。若输入未由产品正式接受，保留失败现场，再依据同轮实际界面判断是否用既有原生选择器补验。离线仅核安全入口与界面表达式。
- 同一负责人原 Task/turn 到可判定实际终态后才核最终计划。中间结构拒绝保留在 `proof/original-plan-rejected-*.json`，不重放或自行填计划。真事件、原生 items/活动数、实际 turn 终态、计划版本推动当前工作等待，统一 25 分钟绝对上限。无新进度时保留原键及诊断。
- L 真下发 A。A 封存并实际验证 V1、终态释放和正式结果消费后，核宿主唯一自动登记 B、独立 M14 Task/Run/native session/PID birth 和实际领取。当前 V1 的未审 UI、B 在途无判决/无下游及产品正式已交付 UI 分别留存。B 实际全文读取原规格和同一 V1，对两维提供独立真实证据、原报告和正式 PASS 回执，安全终结后 L 推实际下游读同版并请求交付。C 保留配置，第三 actor、attempt、admission、budget 及附加 M14 委派均为零。
- 成功后以原 ChildProcess 正常退出、无活动原生、实际监听关闭为依据留下保存件。按以下命令用准确 SHA 核本轮已关闭的 SQLite，不接其他数据库。

```sh
shasum -a 256 /private/tmp/willyou-frozen-review-a72.4fe5285k/proof/normal-exit.json
node /private/tmp/willyou-frozen-review-a72.4fe5285k/closed-review.mjs --closed <实际退出回执SHA256>
```

## 判据对应及未执行

- 冻结合同为 A2.0 的 M17-A029 U/I/E，F1。原 DEV08/DEV39 已报实际官方生成本项目关系，B012 已报实包手工同名/同模型 B 选择。A72 用真实自建路线补自动派审、独立原生、同版及实际下游。F1 仍要求已证适用的另一执行器，当前实包入口只验证同模型两实例的 Codex 读资格。需由协调者核适用的原档或另做当前合格执行器取证。不得从两同模型真实会话推断第二种执行器通过。
- M18-B037 U/I/E 的 C1/C2 要求双方真实模型、独立会话、L 派 A、Host 自动派 B、当前有效 V1 审核和证据才准正式交付、B→C 不递归。该共享真实链按此验收，不额外要求 A/B 驱动种类不同。当前只有离线完成，需协调者实包运行及合并原 U/I、实际历史 C1/C2 适用性。
- 原文件/浏览器/PTY 为已标明哈希的独立旧记录。本轮对照确认两个隔离 Git 根、P2 独立草稿和四个不绑定 Bot 的普通 Task，旧文件/浏览器/PTY 未在本轮重跑。
- 如后续另验 A085，可在独立授权的新 scope 对 `review-proof.mjs` 的 `captureSnapshot` 复用 11 类只读提取。当前实验无第二个正式执行 Work，P2 为隔离对照草稿。此轮最终断言对应当版初稿单 V1 和零 C，A085 两代正常/异常链另验。
