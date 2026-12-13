# M17-A107 固定 Node 的非零退出、原始字节与独立暂存

当前版本 feature/0.1.8、HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067。正式冻结构建源 /private/tmp/M17-A004-original-reply.1bo6lREf/build-source，应用 ASAR 85dd25c75f528b842e3c56386e5222fe179dddf037177b423ee7facafef79bec，真实包内锁定 Node v24.24.0。三份涉及的生产文件与现行工作树逐文件一致，具体散列见 evidence/source.sha256。本试验无生产源码变更。

A107 原第 1、3、5 步的自主系统补项。原公开账记录固定运行器退出 0 正控、真实缺库、预检失败、截断和取消。新增验证故意相同真实候选和输入，运行器必须能直接以 7 为正常预期，解析退出、stdin/argv 双流转义与跨块 UTF-8、逐字比较 stderr。第二个原 case 只改变预先冻结的 stderr 预期一字节，实际判为 FAIL，第三个 case 保持先前输入仍 PASS。各 Case 均试读上一 Case 在自己的临时目录所写同名标记并观测为不存在，当前暂存可写可读回。既有 Node 探针核实原候选只读、原 Git 目录不可读及暂存正控。实际 Git 候选 SHA 1b115de3700bc8c20ce7813addfa819191aff91e，原 Git tree/index 状态、无 remote、原文件字节及 SHA 全部相同。

原 case 是本地合成业务，未接入受管软件作者或独立 QA。两角色实际环境和正式权限、同一业务 QA 的真实上游仍是 A107 原合同缺项。

首试 Electron-as-Node 的 fs 特殊 ASAR 处理拒绝读取整个包，发生于启动任何 Node 子进程前。保留 fixture-asar-read 原件。独立真实 shasum 读取物理文件后执行同一固定配方，实际会话 69108 退出 0，1/1，3 条实际 case 结果 PASS / FAIL / PASS。记录观察结果的短程序依赖真实 /usr/bin/sandbox-exec，现行生产 runner 以实际 child.close 形成原退出结果。初始 Vitest 执行 PID 42932 独立查证 ESRCH。没有采集每个自然结束的短 Node 子 PID。两验证根及合成 Git 根已释放。

从私有 source 使用已核 toolchain：

    env -i PATH=/usr/bin:/bin HOME=/private/tmp/willyou-a107-nonzero-streams.yg3VLK70/home TMPDIR=/private/tmp/willyou-a107-nonzero-streams.yg3VLK70/tmp WILLYOU_TEST_CACHE_DIR=/private/tmp/willyou-a107-nonzero-streams.yg3VLK70/cache WILLYOU_A107_PRIVATE=/private/tmp/willyou-a107-nonzero-streams.yg3VLK70 WILLYOU_A107_PACKAGED_RESOURCES=/private/tmp/M17-A004-original-reply.1bo6lREf/package/mac-arm64/WillYou.app/Contents/Resources ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile=/private/tmp/willyou-a107-nonzero-streams.yg3VLK70/evidence/vitest.json src/main/core/bots/a107-fixed-node-streams.private.test.ts

只对本地创立的项目和包内 Node 执行已批准隔离。无系统前台、网络、账号、模型或日常数据。重复运行使用新的隔离 evidence，以保留这些实际原件。
