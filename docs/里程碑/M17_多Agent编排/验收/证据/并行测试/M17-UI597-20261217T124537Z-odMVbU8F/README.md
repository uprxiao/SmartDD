# A043 释放事件与 A053 冷启动规划

2026-12-17 20:38–20:47（UTC+8），Darwin 25.6.0 arm64，feature/0.1.8，源码基点 c3689fd94，独立目录 willyou-a043-r596.odMVbU8F。源文件与测试副本逐一比对一致。

## A043 · U/I

原实包有负责人通知排队间隔较长的现象。用真实准入服务和事件订阅复现同步释放后同一 Work 被扫描两次，新增断言红测，定向组其余 6 项通过。现在仅合并本次扫描内同步发出的同 Work、任务及准入 ID 的释放通知。仍唤醒同成员的其他排队任务，稍后独立发出的释放通知仍重新扫描。相同定向组 7/7，完整 plan-service.test.ts 215/215。没有把重复扫描归为全部耗时的唯一原因，未测新包墙钟提速。

## A053 · R595 旧签包与现场

沿用 [R594](../M17-UI594-20261217T122635Z-z5tJIHY1/README.md) 签包。独立目录 willyou-a053-f2-r595.SVi9AcWp。首个进程 91554 第二个项目尚未出现在侧栏，操作中止。正常退出码 0，原生进程已停且两个端口关闭，WAL/SHM 尚存在，退出清场断言未过。原库完整性通过，两组一已确认一草稿，正式执行数零。新进程 35216 经数据库设备号、inode、原件摘要及包校验后在同库打开两组。旧观察器拒绝新 PID，未操作 Git。

第二组确认后，准备按钮返回角色与权限受阻，未生成负责人回合。历史凭据证明可查，但启动入口未刷新当次订阅绑定。经当前应用两个状态查询，读写资格均 verified 且原请求匹配。复核事件仍为 14、原回合为空，在真实 UI 再次准备，候选通过。两组各自通过预检、受理一次。20:45:48 观察两条正式运行、两条 domain 和两条 cases 已派发、六条准入已占用。应用在途，保留原进程。观察器首次按空闲端口数判定中止，零输入。修订后核对原两个端口、进程与目标，附加本机业务监听不作为操作入口。

文件名保留共用 A044 驱动前缀。此处只记录 A053 进展，仍需实证双方正常释放、共享元数据争用、双方交付和清场。实包未包含本轮源码修正。

物理观察记录 capture-805d06d0-06f7-47cf-bd30-5652c03576b6/timeline.jsonl 在 1797511543346 ms 捕获两名原作者并行。两个不同工作树实际指向同一 Git 公共目录，依次核验进程 52979、58959、52979 均在运行，复查两条绑定未变。此时尚无两个集成操作互斥的证据。

## A053 · 源码回归

首次红测未触发刷新。另一个红测在异步核验期间把草稿改成已确认，原实现仍排队。现在用户发起准备时只尝试恢复原 Profile 的订阅绑定，重新计算全部检查，准备状态、版本、团队或目录漂移则停止。受控资格下覆盖只读状态不触发刷新、缺资格零创建、恢复后唯一准备任务和状态变化拒发。定向 2/2，主进程类型检查通过。运行 scripts/run-tests.mjs，原生组设 WILLYOU_PROJECT_TEXT_NATIVE=1，missing-output-supplement-regression、specialist-preparation、native-profile-qualification 三文件 79/79。修正测试回调返回类型后定向复核通过。另运行 src/renderer/features/bots 三份文件，62/62。

## SHA-256

- `src/main/core/bots/work-runtime.ts` · `1572b51f68deadf6f11d87e45afdaea5d43c4a4bce1fa88027d784a29f0dcc59`
- `src/main/core/bots/plan-service.test.ts` · `1bf407c19b516e4a70a805ed1d8a027d1d71c4c3dd6224f7f66185abfc958763`
- `src/main/core/bots/preparation-service.ts` · `e796ea4ab988c7aa8b3e37d791a6a666e53f9e51ade3b5f5c2ca658db51c9fc8`
- `src/main/index.ts` · `e8805195be4f7d19494e7c252e26225538f42925f00d7149c37e7c33dc20b391`
- `src/main/core/bots/missing-output-supplement-regression.test.ts` · `fdff9e974d10722432a2830ff2ed6c3caf257e8e3c6444394c8126a804dde220`
- `proof/P1-a044-accepted-original-feature-once.json` · `fa1462359e225a54500a379630b0672f09c0cf7c637af98f50b7dc2e60b9ac67`
- `proof/P2-a044-accepted-original-feature-once.json` · `855bc525cbb160dd51c86dd062267996e078b986762dbd17390167c697d7c566`
- `resume.mjs` · `65f703e2fe3ed1adb18e6a79a404272e7a874dfa7f3bcc89cb20817ecb6971b8`
- `renew.mjs` · `04c25e2f7e863f558289b5dab406f3ed027a2e3d731af20333e91695e6768b54`
- `watch2.mjs` · `283c01f4a1c2f6c22e0889d94be57e98e3e7e8a740a358f9516083a3c8104690`
- `capture2.mjs` · `afcdea155d3a7f613e3b2104d76fd9b0727387934a3c5c0496eea30b85d8a33f`
- `sync2.mjs` · `09a763db0cbfe1e4faa47f9e5eb67b2f4b2454d277940d1c0ae113e2845be505`
- `align.mjs` · `bd3666a5a43b25e56e81384ea49f65d884d03a65c56b436b78bd0c3c6988abf0`
