# A098 恢复订阅后的资格、绑定与启动

2026-12-16 07:49–07:55（UTC+8），Darwin 25.6.0 arm64，feature/0.1.8，bac0970cf。复核 [ES576](../M17-ES576-20261215T162900Z-TT26idb4/README.md) 的 4021 份输入与签名包，启动前一致。新建隔离项目和 userData，原夹具克隆的目录权限首次预检被拒，收紧后复检通过，旧根和越界根均拒绝。实验中规范化策略误升 3/6，精确比较误升 0/6。该实验为主架输入。

- 订阅登录恢复，Docker 引擎 29.6.2 可响应。实包界面验证原生读取、压缩与恢复，再验证作者受准写入、拒绝和排空，两个独立请求均 verified。
- 界面确认订单功能需求后，原负责人首版模板类型不合法，次版通过并封存。正式受理一次。此处只记录到启动，未判交付。隔离 PID 66063 在途，现场为本机 /private/tmp/willyou-a098-r577.PF0tYAh0/proof，结束后核退出。
- 启动后只新增团队服务集成测试。主架自审、选研发代独架、停用独架均拒绝，原版本与绑定保留。Node 26.5.0，vitest run 的 team-service、plan-service、native-profile-probe 和 native-profile-qualification 四文件通过 233 项。另设 WILLYOU_PROJECT_TEXT_NATIVE=1，按 DEV37 durable project text candidate 过滤 plan-service，通过 13 项，包含默认跳过的 11 项及两项重复。tsc --noEmit -p tsconfig.node.json 退出 0。

[回执与摘要](writer/attempt-001/result.json)
