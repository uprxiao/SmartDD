# D13 Bot B0.9 联合技术验证证据

- [实际结果与待验账](../../../技研/前置实验与结果_D13_20261204.md)、[M18 Bot 与团队记忆机制](../../../../M18_Bots数字员工/技研/Bot与团队记忆机制_D13_20261204.md)。
- [原型红测](ui/red/results.json) / [同路径深浅对照绿测](ui/green/results.json) / [全群回归](ui/regression/results.json) / [源码 SHA](ui-source-sha256.txt)，[截图](../../../../M18_Bots数字员工/原型/截图/Bot-B0.9/)。
- [真实主链角色与实际模型/Skills](team-chain/README.md)，[总账](team-chain/summary.json)，原红与新合同、记忆实际工具证据、未知不重发、真实进程清理及密钥扫描按其 manifest。
- [26 真实源、12 Bot、M13 生产源码回归与冻结 bridge](skill-audit/README.md)，[Orca/T3 记忆源及候选](skill-audit/memory-research/README.md)；原红、源码哈希与脚本保留。
- [真实 M14 AgentStore/RunService/原生模型 A/B 四回合](host-live/README.md)，25/25 检查，实际读证据、旧版本拒绝、真实 DB 重开及进程清理。
- [额外八个条件 Skill 真模型读取与客观验证](conditional/README.md)，严格红/离线语义及真实宿主执行边界分列。
- [实际 SQLite migration runner 候选/记忆权限与恢复](memory/migration/run.log)，[共享记忆并发](memory/migration/team-concurrency.json)。
- D12 [可恢复原型基线](../Bot-B0.8_D12_20261204/prototype-source.patch)，D13 同 HEAD 合并原型补丁及 SHA 见本目录，生产源码未修改。

P/U/T 分层，全部隔离合成业务输入；不归档运行 HOME/TMP/cache、凭据或日常项目。真实模型只使用明确受准配置，不等于完整正式 Bot/ACL/运行引擎或打包 App 通过。
