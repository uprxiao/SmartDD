# A009 / B019 手动升级的跨项目回归

2026-12-15，macOS arm64，feature/0.1.8，2fbbeaa41 上增补 [work-launch 测试](../../../../../../../src/main/core/bots/work-launch.test.ts)。[结果与输入哈希](writer/attempt-001/result.json)

真实临时 SQLite、模板、成员、工作受理和快照服务，预检与准入用合成夹具。同一模板在两个项目建实例，P1 绑定具体复核人并保留本地 SOP。先受理旧工作，再发布模板 V2，手动选择模型和 SOP 更新 P1，旧预览再次提交被拒。P2 实例不变，旧工作快照未变，只有新工作取得新版。重开数据库核对两份冻结成员信息及原复核关系，运行总数仍为两份。

类型检查通过。work-launch、team-service、configuration-service 及 bots-workspace 四文件在本机 Node 26.5 直接运行时，69 项通过，50 项因 localStorage 未定义在界面初始化失败。用 NODE_OPTIONS=--no-experimental-webstorage 让 jsdom 提供页面存储后 119 项全部通过。隔离源码用项目 scripts/run-tests.mjs 在 Electron Node 下复验同四文件，出现 macOS task_name_for_pid 诊断，退出码 0，119 项均通过，去重只计一次。

A009 原判定保留。未启动图形应用或真实模型，B019 的在途会话、手动升级前后两份真实工作与实时撤权仍需实包验证。
