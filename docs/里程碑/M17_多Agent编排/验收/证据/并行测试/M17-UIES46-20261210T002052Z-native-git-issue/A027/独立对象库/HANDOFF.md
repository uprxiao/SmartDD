# A027 / A038 私有 Git 对象库对照

本轮运行冻结 2c59d23fea67768b7fedfee17b6c4be84fba7879e1193ff1426c8ac0a727e020 的真实 GitWorkspaces 注册和原对象核验代码。对象准备由私有测试 adapter 调用真实 Git，尚未连到下一轮生产发行入口。

- 从实际原 worktree_add 的单一物理回执、原 checkout branch 和准确 sourceHead 准备。实际对象清点恰有一份 commit、三个 tree、两个许可 blob。未创建 alternates 或 HTTP alternates，也不从环境加载替代库。两个许可 blob 由真实 cat-file 返回并逐原件比对存储 SHA 和字节。
- 暂存的旧前置请求、原 checkout ref 回退、登记项目源单独回退、相同路径物理 inode 换过四项均拒绝，并在任何新对象目录建立前阻断。未授权独有 blob 和旧前置 commit / blob 分别按原路径及原 OID 读取，实际 Git 返回 128、stdout 0。
- 私有 index 中连续真实 read-tree、add、write-tree --missing-ok、commit-tree 后，唯一受准改动是 src/edit.txt。已登记 checkout ref 与本机原项目 HEAD 均不动，原项目字节和主仓 Git 共享对象库未收到新候选。试验动作只修改自己的授权文件和私库；独立闭库 quick_check=ok、唯一 worktree_add、零 secret。
- 完整批准 tree 会暴露树名和 OID。未授权路径如恰好指向一个许可 blob 的同一 OID，实测能通过相同内容的对象读取拿到相同字节。对象层对不同内容的隔离、真实载体文件系统可达性、路径授权和实际模型调用应分别验收。

## 可复用 claim / issue

- 冻结 `src/main/core/bots/plan-service.test.ts:2029–2089` 组装实际前票版本、独立研究复核、真 FF、后票受理 SHA，再核 M14GitInputAuthority.admission / M14BotResourceAuthority.verifyCurrent。原基线回退失败，正常向前快进可保持已受理的旧 SHA。该轮的角色和原生授权仍是受控。
- 同冻结文件 `:1092–1100` 给出实际 `tryClaim`、绑定实际 M14 task/turn、`beforeNativeIssue` 和发出回合之间的精确边界。
- 已归档 `docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-IS01-20261209T101226Z-native/A038-发行前Git基线/a038-final-admission.private.test.ts:315–463` 可直接复用，尤其 `:386` 的 claim、`:432` 的拒发和 `:449–452` 的同键正向与重试。复用先前 adapter 的纯脚本入口 `/private/tmp/willyou-a038-live-source-y0pNs3ym/make-issue-fixture.py` 把同正式 fixture 的后票作为未发原回合，拒绝时核 `budget=reserved, runId=null, issue=0`，恢复准确 SHA 后 `issued, exact runId, issue=1`。
- 当前生产入口 `src/main/index.ts:396–399` 先校验真实 Work 运行再进入 `src/main/core/bots/admission-service.ts:293–309`；`src/main/core/agent/agent-task-service.ts:1251–1258` 是原 native 调用前的真实回调。对下一轮接点复用这些原断言，并在可观察状态上核 rejected runs 未生成 scope/候选收据，正确新 root 的 scope/原键应只产生一次。

入口 `run.sh` 须从新的同前缀隔离私有根运行，复制源及调整其 round_root 便于实测。当前根保留真实 Git 与关闭数据库，不复用其实体库继续发行。
