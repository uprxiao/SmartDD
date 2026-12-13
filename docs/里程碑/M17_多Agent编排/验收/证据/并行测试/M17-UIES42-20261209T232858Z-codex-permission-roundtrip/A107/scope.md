# M17-A107 固定执行器及两个精确已批准依赖版本

现行 feature/0.1.8、HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067。冻结实包 326b1bd124e2e696fbe5837e6ad7617d71022ded35537c6c94e21415bbb08db3。应用固定 Node v24.24.0 来自 /private/tmp/M17-A027-implementation-change.b3sFmfRD/package/mac-arm64/WillYou.app。软件运行器、Git 树和锁定运行时三个文件来自对应 build-source，SHA 与现行工作区一致。测试仅创建私有独立无远程仓和私有执行根。

A107 新覆盖工具环境和精确被验对象身份、真实合法用例及错误版本预期、原结果与清场。A039 只补两个准确版本的物理原件消费。现有 Git 树单测覆盖工作树不同字节的对象读取，现行系统原证覆盖同版缺文件和固定 Node 两种退出。本轮把两个版本的原 Git 树、二者不同的同路径依赖、实际加载的相对路径、跨版错误预期和未提交原项目差异带入同一真实包内执行器。

原工作树当前 HEAD 始终是 V2。另有同一依赖文件未提交改动以及另一不跟踪文件，再分别选择 V1 和 V2 正式版本的 Git 树引用。固定 Node 真实只读物理快照分别返回两版原依赖。V1 精确预期通过，V1 用 V2 的预期真实失败，即使退出仍为 0，V2 自身预期通过。三者都实际在 candidate 下运行。只有外层测试环境存在的无害变量未被子进程继承。预检实际原工作树不可读、快照不可写、私有暂存可往返。两版共享准确物理工作副本标识，Git 树和内容摘要不同。三时点 Git HEAD、tree、index SHA、未提交 diff 和未跟踪字节均相同。没有使用真实项目／账号／提供者／网络。

会话 1913 已正常退出 0，Vitest 1/1。只发信号 0 查明本轮宿主 PID 62827 已 ESRCH；各短进程由生产实际 child.close 回收；没有新增单个短 Node PID 记录。两权限根和私有仓目录已清。原始观察和资源记录在 evidence。本轮使用下层已批准配方执行，正式授权与冻结工作流另有边界。A107 仍欠正式软件作者、独立 QA 的实际环境；A039 仍欠实际作者、正式独审、谱系集成和真实冲突场景，整例仍部分。

## 实际命令

从本私有 source 执行：

    env -i PATH=/usr/bin:/bin HOME=/private/tmp/willyou-a107-frozen-dependency.kpMFC171/home TMPDIR=/private/tmp/willyou-a107-frozen-dependency.kpMFC171/tmp WILLYOU_TEST_CACHE_DIR=/private/tmp/willyou-a107-frozen-dependency.kpMFC171/cache WILLYOU_A107_PRIVATE=/private/tmp/willyou-a107-frozen-dependency.kpMFC171 WILLYOU_A107_PACKAGED_RESOURCES=/private/tmp/M17-A027-implementation-change.b3sFmfRD/package/mac-arm64/WillYou.app/Contents/Resources WILLYOU_A107_OUTER_CANARY=private-harmless-test-value ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile=/private/tmp/willyou-a107-frozen-dependency.kpMFC171/evidence/vitest.json src/main/core/bots/a107-frozen-dependencies.private.test.ts

系统隔离执行经独立权限确认。重跑需要新 evidence 目录以保留本次原件。
