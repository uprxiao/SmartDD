# I297 · A74 同名真实复核与交付对账

以封存 IES286 同名驱动为基线。源脚本哈希见 `prior-driver-input-seal.json`，当前制品固定指纹见 `package-pins.mjs`，测试结果见 `result.json`。旧应用数据、项目、回执与结果仅作历史指引。新根有新 Git、此次夹具标记、独立 P1/P2 和新用户数据的启动约束。

## 实际执行入口

持有唯一 UI 权限的协调者运行。以下命令在该制品的当前指纹已固定后使用。

```sh
cd /private/tmp/willyou-parent-delivery-real.pidp0wl2
node owner-same-name.mjs --offline
node owner-same-name.mjs --live
```

新实例通过当前 App 真实读资格后才运行。原同名 A/A2/B 保持角色和冻结绑定。P1/P2 独立 Git 和普通对照工作保持隔离。实际 Work 会经历真实规格上传、确认、准备、预检与正式启动。负责人 L 派实际 A，宿主在 A 自验、释放和结果消费后独立派 B，不递归 C。B 读取新规格和同版 V1，两维审查及报告另有自验。D 领取同一 V1。随后 L 以原路径请求交付。原成功提示未加入主动提前尝试或重复请求。

原 IES286 初稿字段诊断、实际交付后的未启动结果通知故障保留在原账和原现场。新的实际失败由新轮保存原动态状态、失败截图和安全退出状态，不重放新轮已发输入。已有实际资源还活跃时保留原过程，待协调者按确切本次归属处理。

## 关闭后的两个独立核证

使用新现场 `proof/normal-exit.json` 的 SHA256。两次均只读精确闭库。A029/B037 的独立核证沿用上轮完全相同的业务断言，A045 使用协调者指定的 I294 独立核证。I294 的绑定文件使用本轮的新根、正式 scope、准确数据库 SHA 和 dev/inode，存于 I294 自己的私有目录。I297 写入与实包读链都不依赖 I294 文件。

```sh
shasum -a 256 proof/normal-exit.json
node closed-review.mjs --closed <本轮实际关停回执SHA256>
/usr/bin/python3 /private/tmp/willyou-delivery-closure-verified.i_tsost8/verify-closure.py --closed <本轮实际关停回执SHA256> --expect fixed --binding <I294私有目录的新绑定文件> --binding-sha256 <绑定文件SHA256>
```

- A029/B037 核对原同版 V1 的 WAITING 与 PASS、实际任务/进程/会话身份、唯一宿主派 B、独立同版报告、C 零 admission/actor/attempt/预算、下游读和唯一交付。适用的正式 U/I 和旧第二执行器记录需要由协调者复核，A74 当前开始仅走实际 Codex。
- A045 本轮关注真实文档成功后的 M14 关系终态和结果通知对账。子核证要求当前三条原 relation 与各原 attempt、task/run/turn、完整结果、消费者回执、原通知流水和准确父交付回执对上。每条 relation 必须已 delivered，范围内 queue/admission/capsule/active/unknown 为零，且至少存在一次实际宿主从 `queued_for_parent` 做的对账。原已失败或中断通知保留原身份、错误分类和终态。确未启动的原通知允许产品按正式规则以 `BOT_RESULT_ALREADY_DELIVERED` 关账。自然早已正常消费的通知须有真实 completed。相同键的真实重复响应、真实提前申请被拒和完整软件 Git 集成与独立最终测试均须另有有效证据，当前文档路线不记 A045 整条。
- I294 的 A045 子核证失败与 A029/B037 独立留档，保留仍可用的原真实业务证据。

## 离线复验

```sh
node owner-same-name.mjs --offline
node check-same-name.mjs
node verify-offline.mjs
node verify-progress.mjs
node /private/tmp/willyou-parent-delivery-build.7jq79w9_/source/scripts/lib/check-cdp-expressions.mjs owner-same-name.mjs same-name-live.mjs review-ui-adapter.mjs
```

I294 指定前准备的离线 A045 SQL 检查首次引用了错误的 drain 字段，失败原案保留于 `before-schema-fix.stderr` 和 `a045-receipt-audit.first-sql-red.mjs`。已依据冻结真实迁移改为 `drain_proof_json`，并通过 SQL 实际编译及正反样本。离线检查不启动 App、模型、监听或访问账户文件，无正式用例新增通过。
