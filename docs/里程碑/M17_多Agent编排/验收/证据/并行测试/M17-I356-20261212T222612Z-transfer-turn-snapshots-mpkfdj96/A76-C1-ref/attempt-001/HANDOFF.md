# I356 A004/B025 同一原任务转交

在持有唯一实包时段时，从新建的空数据根运行一次。

```sh
node /private/tmp/willyou-transfer-turn-snapshots.mpkfdj96/owner-a76-c1.mjs --live
```

入口继续绑定 A76 签名包。清单 SHA256 为 `79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741`，ASAR 为 `31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d`。沿用已授权的专用测试订阅入口。本次由 App 自己取得当前读取和作者资格，由新隔离运行目录承载两个真实项目和 O1/O2。原 I341/IES353 数据库、两条 Git 引用和旧错误保留原状。

O2 原回合闭库在 `actual-O2-closed-snapshot-extract.json` 留存脱敏关联。原断言把该回合的两个正常快照误认成用户 Git 改动。before 和 after 实际 commit 均为 Git 无父提交，带 WillYou 的真实快照消息，内容树等于 P2 原 HEAD tree。原 SQLite 关联同一 Task、Run、Turn、Git 根和物理目录，记录零文件变化。原闭库、错误和工程基线均按哈希复核。

- O1/O2 在步骤自身真实完成后对照所有引用。只接收 SQLite 记录、Git 对象、物理根、确切 before/after 和实际树一致的新增引用。除此之外，完整 refs、HEAD、符号分支、状态、远程、文件字节和权限、目录物理身份保持严格一致。
- 只从原 O1 真实入口转交。确认前同一 Work 草稿、原负责人澄清、只读原项及零正式运行均继续检查。澄清和规划阶段只接受由本次特定回合实际产生的快照。若正常只读阶段无快照，仍严格比较全部引用。
- 正式作者只接受原尝试所引用的独立 Git workspace 和原确切封存提交。若这次作者有快照，逐条核其真实工作树和 before/after 树。若任何其它引用变化，将保留完整证据并停在原状态。两处入口均需同一 Run/Attempt/原 M14 回合/版本。
- 最后 P2 与 O2 完成后的真实 Git 全量快照严格比较。保留两组团队及同模板成员、原可编辑状态和原工具记录。

可重复的离线检查在本目录运行。

```sh
node --check owner-a76-c1.mjs
node owner-a76-c1.mjs --offline
node verify-snapshot-guards.mjs
```

本轮核了原故障重放、真实 Git linked worktree 对照，以及 32 个负向输入。静态冻结产品范围门、包与路径、11 个 CDP 表达式通过。实包 O1→团队及正式工作链仍待本轮实际运行。正式条目仍须原合同各层，A004 的 F1 另一执行器与历史 C1 其它业务取证范围沿用原权威账。
