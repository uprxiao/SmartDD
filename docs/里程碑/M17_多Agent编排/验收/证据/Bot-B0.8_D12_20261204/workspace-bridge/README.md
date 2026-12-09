# D12 最小文件归属桥接实验

**结论：一个真实代码集成测试通过，5 个独立观察通过。** （与上一轮 128 个现有测试区分，不作为正式 Bot I/E 验收。）

- 环境：同 /tmp/d12-workspace/env.txt，Darwin arm64、HEAD ae18e0007，使用原项目 Electron Vitest 脚本和已有 native broker，独立 HOME/TMP/SQLite；生产源码原样，未连接实际 Agent、浏览器、日常项目/凭据或真实应用，只读引用现有代码。
- bridge.test.ts：真实 openDbClient/runBundledMigrations、ProjectService.createProject、AgentStore.createTask、FileSourceResolver、FileRootsService、FileService、FileRecoveryStore 和真实 NativeFileBroker。AgentTask 实际记录而非伪造的 TaskID；候选 fixture SQLite fixture_work 将合成 Work ID 映射实际 Task ID 与明确 cwd，host-only 候选 artifact 索引绑定来源 work、task、版本、hash、snapshot root；后两者不是正式 Bot schema/RPC。
- M1：两独立实际 task root、同时存在同名项目文件，打开 A、B 选择精确任务 source ID/root，读取不同实际字节和 documentKey/lease，未把项目同名文件误当成果。
- M2：关闭 A 最小 scope，B 的旧有效 ref 仍可读；重开 A 映射到原真实任务及正确 root，不新增 AgentTask/Run。
- M3：真实封存 V1 在独立临时 root，当前 Task A 同名文件变 V2；候选 host 映射先核现有 Task + snapshot SHA，调用已有 FileService.openTaskAttachment（主进程调用者本须可信地解析原任务附件；本轮是内部桥接，不新增 IPC），得到 native 私有单文档 capability，sourceReadOnly=true 且 writable=false；读取 V1 SHA/字节；试保存由生产 FileService 拒绝 PERMISSION、快照实际 SHA 不变、V2 当前文件不同。
- M4：没有实际 task 映射的草案被候选桥拒绝；真实 resolver/openScope 对不存在 task 返回 MISSING。
- M5：B 实际任务 cwd 不可用、项目里仍有同名文件时，候选桥择确切 task-cwd 源失败而阻塞，未从项目目录暗换根。
- 实际 SQLite integrity_check=ok，测试最后关闭 broker、所有 scope/owner/文件观察器和临时 DB，删除私有测试根。

真实可复用路径已验证：**经可信主进程按实际 task 归属精确发原生根 lease；历史成果可参考既有私有只读附件 capability 而不发通用历史根 lease。** 还需正式开发前定型真实 Artifact / Work → AgentTask/Attempt / 原任务事件身份和版本/hash 解析；须保证实际 runtime 的权限、真实 IPC 只能以授权的不可变结果索引打开，禁止 renderer 自报 snapshot 路径。本实验不是操作系统层不可变承诺（临时快照文件由候选索引识别），不证明真实 M18 GUI/浏览器/权限/任务分派，也不保证失去项目权限后旧链接仍获准。正式桥仍需把主进程的可信 ID 验证、撤权、内容损坏/清理、版本持久化及重开能力接到实际权威数据。

复现：run.sh（本机已装依赖）；vitest.config.mjs 指向现有源码路径，私有 node_modules symlink 指向既有依赖目录（归档仅保留脚本/报告/结果；重跑可新建 symlink），不修改原仓库。源及 broker 校验值见 source-sha.txt；结果 result.json、运行日志 run.log、exit.txt。
