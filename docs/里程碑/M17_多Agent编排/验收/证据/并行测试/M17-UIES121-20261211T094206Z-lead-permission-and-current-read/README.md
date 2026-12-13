# M17 A092 原目录撤权与无通知重读

在 `feature/0.1.8` 的隔离 macOS arm64 实包验证。两项 Work 使用独立项目、成员、Task 和原生会话。实际 Claude CLI 由私有确定性本机响应端驱动。

- **修复前。** W1 自动压缩后旧读取失效。读齐当前材料后，短暂撤回原负责人私有目录权限。macOS 返回 EACCES，宿主仍接受原请求，闭库确认原 Task、Run、Turn 写入一份非预期成果。此前只检查目录是否向其他用户开放，修复后同时核对原私有权限及进程对原目录的实际访问。 [产品红测](DUAL-WORK/attempt-001/result.json) · [原数据库写入](DUAL-WORK/attempt-001/closed-database-original-effect.json)
- **修复后 W1。** 自动压缩后旧提交被拒。重读当前材料后撤回同一目录权限，宿主在执行前拒绝原提交，成果和原受理账维持原状态。恢复同 inode 及原字节后，同 Task、Run、Turn、Attempt 重读并以原键仅产生一份 V1。随后重复提交被拒。 [实际交付与闭库证据](DUAL-WORK/attempt-004/closed-database.json)
- **修复后 W2。** 用量 48000→1800 且零原生压缩通知。新周期的旧读取被宿主拒绝，重读后独立项目先于 W1 恢复交付唯一 V1。两个 Work 都完成交付，实包正常退出。两次夹具红分别是请求上限和长鉴权回执解析，已以保留的真实回执复现、修正后实际重跑。 [实际断言](DUAL-WORK/attempt-004/result.json) · [退出和闭库](DUAL-WORK/attempt-004/cleanup.json) · [回执重放](DUAL-WORK/attempt-003/exact-long-denial-replay.json)
- **集成与相关回归。** 宿主同判据由红转绿，所在文件 11 项通过。两个受控原生集成覆盖错代次、迟到及重复事件、原 UNKNOWN 同键且无新增派发、无通知旧读和独立项目。相关回归 155 项通过、11 项原条件跳过，双端类型和六项原生冒烟通过。 [集成和包核对](HOST-CONTEXT/attempt-001/result.json)

**A092 通过（原基线）。** 按原条允许的实际及隔离受控故障补齐 U/I/E/S。当前冻结源另外经生产独立审核和实际 Git 产生一个原业务 FAIL，随后旧动作被前置门阻断，原失败和收据保持逐字段一致，失败次数保持 1。原同一 Work 后续 V2 实际 PASS 与原 V1 FAIL 共存。 [原业务 FAIL 留存](HOST-CONTEXT/attempt-003/retained-business-fail.json)第四测试适配器已在当前冻结源码验证，仅事后通知且缺动作前控制时拒绝准入，原 SQLite 保持一致，执行器、动作、压缩和持久代次新增均为零。 [独立负例和匹配正控](HOST-CONTEXT/attempt-002/result.json)

- **实际宿主丢失。** 本轮在独立 W2 已交付、W1 原生回合仍在途且尚未新增作用时，终止已核实身份的隔离桌面进程。首次观察等待原执行器退出超时，后续原进程复核已结束，并保全相同数据库、WAL 和冷开检查点。随后实包冷开同一物理库。原 Task、Run、Turn、Attempt、绑定及请求键均保全，原业务尝试和原生回合记为 UNKNOWN。首次冷开断言误把 W2 已交付后的原生资源收尾计为业务变化，按首次实证核对业务字段、原生身份及允许的资源状态变化后，复开原库并经真实界面核对原只读时间线。W2 的交付和业务字段一致，零同键外发、零新派发、零 W1 新成果和零新增业务失败。退出后以 immutable 只读打开数据库，完整性通过。 [实际宿主丢失](DUAL-WORK/attempt-005/result.json) · [冷开实证](DUAL-WORK/attempt-006/result.json) · [退出与闭库](DUAL-WORK/attempt-006/cleanup.json)

[轮次记录](../../../并行测试/轮次/M17-UIES121-20261211T094206Z-lead-permission-and-current-read/轮次记录.json)
