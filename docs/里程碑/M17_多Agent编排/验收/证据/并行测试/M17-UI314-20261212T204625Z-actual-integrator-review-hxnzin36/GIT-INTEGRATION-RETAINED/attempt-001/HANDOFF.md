# I314 · A045 专属 Git 集成的历史核验

私有执行根 `/private/tmp/willyou-actual-integrator-review.hxnzin36`。A74+I305 精确输入清单 `inputs.json`，SHA256 `66c3428c7ba0ed89ddfd2e8f0d9208ce6d5aa8a55f358268e5ccaa635e131408`。同一测试分别执行基线和红测，再从 I313 指纹 `0764a0f99b7487271341dd4a37fa9decb53f971ebf7526498e6908ad9ab9737b` 的冻结副本只复制四个生产文件，见 `bound-inputs.json`。

- `baseline-full` 两项通过。原 Git 仓 V1 审核不通过，V2 用同一作者目录只改一文件，独立复读真实差异，最终两提交按序通过专属宿主快进。相同物理树但无原提交谱系的独立负例拒绝，原目录的暂存、未暂存和未跟踪内容不改。
- `retained-red` 预期退出 1。一项通过，一项在归档相同原角色/原终态/原准入释放后准确失败于 `host.verifyRetained is not a function`。`retained-ready` 保存预期失败前已经实证的终态及原录。
- `retained-first` 和 `retained-final` 均退出 0，各两项通过。最终复跑用生产的 branded UUID 解析器构造错版本，断言保持不变。新方法认可同票、同冻结角色和当前原成果。拒绝错作者、错回合、错版本、上游作者成果代替、错成员修订、未知回合、待核准入、排空哈希损坏、缺原意图、缺应用收据、错应用操作、无可归因 Git 指针效果、污染的真实专属目录、丢失的物理 Git 登记。回滚每项可逆负控，原宿主事实/CAS reflog/普通用户目录的真实前后相等。没有重复应用原快进。
- 测试上下游原生身份、受管资格与进程结束信号使用受控夹具。SQLite、Git、原生回合和准入账的生产服务、原始 Git 对象和业务断言实际运行。当前测试不会发正式业务请求、不会启动已签名产品 GUI 或使用任何供应商，也不覆盖 A045 的独立发布代码审、终验和用户交付。
- 移植调试最初的三个失败保留在 `baseline-first`、`baseline-import`、`baseline-node`。前两轮分别发现移植遗漏 `spawnSync` 和 CLI 模式 Electron 不能作为另一个 oracle Node 进程；随后补上原 `runWorkspaceCommand` 导入。三者不是产品缺陷。

在当前完整私有根复跑，例如 `/bin/sh /private/tmp/willyou-actual-integrator-review.hxnzin36/regress-i314.sh independently-verified`。使用尚不存在的标签，脚本为每轮新建 HOME、TMP 和 cache；通过签名 A74 Electron 的 `ELECTRON_RUN_AS_NODE=1` 运行单 worker Vitest。真实结构 oracle 使用本机 `/opt/homebrew/bin/node`。原测试增量为 `I314-real-host-integration.private.patch`，已与本轮测试文件做反向 dry run。
