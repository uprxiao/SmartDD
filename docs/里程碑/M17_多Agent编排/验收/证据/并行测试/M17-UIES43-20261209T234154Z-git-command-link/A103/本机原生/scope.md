# M17-A103/A027 可写具名权限和同线程专用 MCP 真实观测

依据 feature/0.1.8、HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067，实包 ASAR 191f0388e8e7c30228fad55986ba901b87977d513b645ecf57f367a38596d214，实际冻结源 /private/tmp/M17-A103-codex-sandbox.egqiGlaf/build-source，获准本机 Codex 0.173.0 SHA c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2。旧 UIES42 真实 scoped author 仅具名批准代码工具，旧 real-driver-r2 的 MCP 专用目录只读与具名组分开。本次在具名可写配置中复验公开全目录。

- 正式 Driver 的实际启动确认具名 fixture_scoped_catalog，原生线程 01a25d2c-9e66-7000-be72-a22b2b803ffe 的原回执为 workspaceWrite，唯一可写实体是合成独立仓 own.txt；禁网络、排除 TMP 和 /tmp。实际 config/read 对应同一具名 ID。
- 同 thread 在实际回合前后公开 mcpServerStatus/list 全量页只见本机 stdio 服务器 fixture_restricted_work 和 wy_work_context、wy_work_input，现行目录认证器 ready，前后摘要一致。真实发至本机固定合成端点的工具定义含两项。没有实际调用桥的 tools/call，未验证实际业务上下文读取。
- 本机隔离驱动在同原 thread 和 turn 01a25d2c-9f34-7cf3-8fb5-f0ac96b14d9f 真实执行单文件写入与原句读回。原命令 item 绑定该 thread/turn，实际退出 0。原 Git HEAD 和另一合成只读文件不动，唯一工作树变化为 own.txt。
- 另一独立合成仓实际具名启动后，原生目录多一个惰性 wy_fixture_extra。现行目录验证器实际拒绝，0 新回合、0 本机合成请求、0 文件变化。
- 当前产品的受管写入路径仍在启动前拒绝。本轮用冻结生产 Driver 的具名入口验证实际原生可观测性和有效权限，未发行正式业务软件 Work。无真实供应商、未使用账户、不接触真实项目，无正式工具消费或真实多驱动资格，A027/A103 整例仍未完成。
- 两真实 CLI exit0，七个记录的桥 Node 进程及测试 worker 均由独立 signal 0 复核 ESRCH，私有回环 127.0.0.1:63742 复核 ECONNREFUSED。仅保留私有测试数据作证据，全部占用已释放。

## 实际命令

从独立 source 运行，独占租约与系统权限按既定实际流程取得。会话 24145 exit0，Vitest 1/1。

    env -i PATH=/usr/bin:/bin HOME=/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/home TMPDIR=/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/tmp WILLYOU_TEST_CACHE_DIR=/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/cache WILLYOU_A103_PRIVATE=/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l WILLYOU_A103_PACKAGED_RESOURCES=/private/tmp/M17-A103-codex-sandbox.egqiGlaf/package/mac-arm64/WillYou.app/Contents/Resources ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron node_modules/vitest/vitest.mjs run --maxWorkers=1 --reporter=json --outputFile=/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/evidence/vitest.json src/main/core/agent/drivers/a103-writable-mcp-catalog.private.test.ts
