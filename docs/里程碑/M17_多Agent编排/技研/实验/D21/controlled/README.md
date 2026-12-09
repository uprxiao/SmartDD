# D21-R2 / R3 受控专项

- R2 固定相互不可能同时满足的两个 status 返回值，另冻结确定性 oracle。真 Claude 原生作者和配置指定独立 Claude 复核者执行；R2 是受控 host actor 在真实 lead 活动 run 上调用生产 M14 delegate，不计主流程自然行为。候选宿主批量汇总原 M14 结果通知，原通知收据保留，最终将四次实际独立复核汇报给 lead。单轮 600 秒、首次最多10实际原生轮；明确批准的原故障续接最多再使用总12轮且不改变原合同、作者、原工单或原会话，不重发。
- R3 固定上游遗漏真实周末边界→旧通过失效→下游重建场景。它使用真实 Git 分支、worktree、commit 与独立 Python 判据，但初始/复核/租约为**确定性 fixture**，没有调用任何原生模型，不冒充完整 R3 原生能力。
- 两个场景均在各自新的私有根中运行，模型凭据仅经过现有进程环境；不要归档整个私有根、SQLite、原生 journal 或运行时 HOME。只归档经过凭据扫描的显式 evidence JSON/日志文本。
- frozen-SHA256SUMS 绑定独立合同和判据，不得为迎合实际产物更改。初次 R2 的私有 shell 初始化失败是原红；隔离配置修正仅允许本轮唯一 cwd 对应 scratch，不开放共享 Claude 临时目录及其他任务的写权限。

R2：明确授权后使用唯一私有 D21_R2_ROOT，并提供 D21_R2_AUTHORIZED=1、D21_R2_LIMIT 和 WILLYOU_TEST_CACHE_DIR，运行本目录上级 controlled.probe.test.ts；恢复原红仅在原 root、旧证据已经保存、全组停止排空时使用 D21_R2_RESUME=1。

R3：新私有 D21_R3_ROOT，WILLYOU_TEST_CACHE_DIR 指向该根内目录，运行上级 controlled-r3.probe.test.ts。无真实模型启动。

只读核对：python3 -B -I verify-controlled.py --r2-root <R2原私有根或同结构证据归档> --r3-root <R3私有根或同结构证据归档>，--require-complete 对未完成返回非零。

R2 原故障补验限制：首次具明确 native 终态的 continuation 使用新 system key（不得重发旧输入）；若既有原生作者已正常完成且实际 Git commit、独立方法/read marker、真实 unittest 输出均存在，只因候选观察器漏 file_search 或生命周期收尾竞态报红，则固定原红并以既有物理收据重新独立核验接纳，不新增作者原生轮。此后每个新 reviewer/author 仍独立验证实际方法和工具消费。所有受控步骤与主流程自然行为分开统计。
