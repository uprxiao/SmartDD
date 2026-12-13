# M17 专属集成基线的领取与恢复

真实 Git 和 SQLite 对照中，前票在同一 Work 专属工作树形成当前已审核输入。后票使用该精确 SHA 建立一个实际 M14 工作副本，原登记项目的旧 HEAD、索引及已暂存、未暂存、未跟踪文件均保持。登记项目兼容前移后，原派发基线在原收据中保持一致。

错 Work、异物理工作副本、过时产物、已撤权和未获得原派发的任务均拒。冷启动把派发回执不符的原意图标记为待复核。恢复真实收据后，M14 使用已有副本恢复。两条定向测试和最终 M14 回归通过，本轮前票快进由隔离夹具发起。正式前票集成和后票原生启动待验，A021、A038 保持部分。

[实际结果](GIT-DEDICATED-BASE/attempt-001/result.json) · [测试输出](GIT-DEDICATED-BASE/attempt-001/test-summary.txt) · [增量夹具](GIT-DEDICATED-BASE/attempt-001/fixture-additions.patch) · [证据清单](GIT-DEDICATED-BASE/attempt-001/manifest.json)
