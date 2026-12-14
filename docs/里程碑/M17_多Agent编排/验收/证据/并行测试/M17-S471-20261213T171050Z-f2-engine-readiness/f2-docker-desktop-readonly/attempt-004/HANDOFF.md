# D21 F2 离线准备及正式接续

在当前 SmartDD 目录运行。每次生成一个全新的私有 trial，输出其实际路径、初始 Git SHA 和验证材料清单。

```sh
node /private/tmp/willyou-d21-r480-ready.lle0cr8x/prepare.mjs --prepare-offline
```

- shared-git 复用已验证的 A053 空种子。作者可见原业务规格、自测入口和空的 repair、tests。只有五个文件入 Git，独立核对无 oracle 文件、无远程、工作区干净。
- independent-verification 包含 UIES64 归档的 8 个 SHA 相符的已修正适配器，以及从原冻结 D21 来源补入的 oracle/oracle/test_acceptance.py。9 件材料全部在作者 Git 外，只经产品正式 verification-only 附件及配方绑定。不得加入作者工作树、需求正文、群消息、作者 handoff 或任一作者读取范围。
- handoff/attachment-order.example.json 给出原规格、独立材料和 verification-recipe 的文件路径、名称、摘要及归属。实例只登记一次确认。普通业务规格在产品输入中省略 access 字段。独立材料不使用普通附件路径。样例配方用于离线 binder 对照。实际正式计划的节点键、角色、产物和验证键必须对应选定的原验收范围。
- handoff/offline-result.json 保留签包、固定运行时元数据、空种子和测试结果。真实 R480 schema 和绑定器已校核三份作者或集成者自测、一份独立最终配方。负向覆盖未固定镜像、删用例、改单轮、错人或目标、错误材料和作者或独立模式互换。本地空候选 0/28、空作者测试退出 1 是夹具控制。本轮正式通过增量为 0。

## 生成下一正式 Work 的配方

把同目录 binding-example.json 的结构保存为试验目录的 handoff/actual-selectors.json，只填写原计划采用的真实选择器。每份作者动作使用原节点、角色、产物、非延期自测键和相符的验收编号。最后节点必须是独立的正式 QA，目标是明确专属集成产物。A043 原合同中未来票延期指向实际生产者、专属集成和同一独立最终键。正式最终配方冻结所有 AC01–AC28 和两次复验。

```sh
node /private/tmp/willyou-d21-r480-ready.lle0cr8x/seal-recipes.mjs <trial> <trial>/handoff/actual-selectors.json
```

输出 handoff/D21-verification.json 和 attachment-order.json。脚本重新核对实际适配器字节、原 cases 和原公开规格。通过真实产品入口提交附件、确认和受理。宿主从实际确认版本、具体成员、精确目标、文件证据和实时运行时签发正式授权。工作图按 A038、A043、A044 原业务范围逐项核对，示例图只用于 binder 兼容性验证。

## 引擎恢复后的最短实证路径

1. 从生产固定的 /Applications/Docker.app/Contents/Resources/bin/docker 及本用户实际 ~/.docker/run/docker.sock 核对有效服务端版本与确切镜像。当前预检只验证程序文件、物理套接字归属及固定输入，未连接引擎。后续如恢复后套接字 inode 改变，采用当前实际身份重新取得环境资格。
2. 候选及独立观察都使用 linux/arm64、Python 3.12.8 和 python@sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0。生产命令固定 --pull=never。镜像如未缓存，先按获准环境准备精确 digest 并验证 OS、架构、镜像 ID。
3. 分别取得生产实际 python-container 自测和 python-observer 环境证明。候选或作者只读快照和临时写测试，独立观察器只读自己的代码、对候选只经本轮私有环回，核双方不同 PID 命名空间并记录真实关闭。作者自测只使用源码里的作者测试。
4. 原前票完成、独审及真实集成后，后票按原领取的新 SHA 执行。核 A043 可延期与不可延期的正负原样。锁最终精确专属集成 Git SHA 和源码快照，正式 QA 用相同版本独立运行两次全 28 项，并分别核完整报告、终态、退出、物理释放及闭库。逐项归档实际结果。
