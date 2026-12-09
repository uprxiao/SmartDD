# D22-S1 统一宿主真实恢复证据

[专项计划](../../../技研/实验计划_D22补验_20261204.md) · [实际报告](../../../技研/前置实验与结果_D22补验_20261204.md) · [独立核验](verified-summary.json) · [候选源码](../../../技研/实验/D22-S1/) · [SHA256](SHA256SUMS.txt)

- [preflight](preflight/)：真实冻结夹具和候选测试、0模型、源码差异。
- [actual/evidence/crash-seam.json](actual/evidence/crash-seam.json)：实际 A 待审核、B 活动、C 原排队三态、旧宿主/进程身份、M14 快照。
- [actual/evidence/recovery-classified.json](actual/evidence/recovery-classified.json)、[recovery-before-continue.json](actual/evidence/recovery-before-continue.json)、[recovery-after-continue.json](actual/evidence/recovery-after-continue.json)：旧组排空、unknown、暂停无新启动、原 accepted 收据唤醒及新 system 输入。
- [actual/start.txt](actual/start.txt)、[actual/continue.txt](actual/continue.txt)：真实中断、同一指纹继续；[native-run-owners.json](actual/native-run-owners.json)、[native-identity.json](actual/native-identity.json) 核真实宿主与 native binding/session。
- [actual/evidence/result.json](actual/evidence/result.json)、[独立最终完全验收](actual/independent-final-oracle.json)：实际12轮、3条当前审核、6/6两次、交付、全部组排空；完整 Git 源树单独核验。

原始私有 SQLite 与 native HOME/journal 不入库；仅许可字段和哈希，无凭据。原D22自然 M12 红保持不变，本专项提供独立受控补验。

复验（不调用模型）：在仓库根目录执行

python3 -B docs/里程碑/M17_多Agent编排/技研/实验/D22-S1/verify-recovery.py docs/里程碑/M17_多Agent编排/验收/证据/D22-S1_统一宿主真实恢复_20261204/actual

在本证据目录执行 shasum -a 256 -c SHA256SUMS.txt。
