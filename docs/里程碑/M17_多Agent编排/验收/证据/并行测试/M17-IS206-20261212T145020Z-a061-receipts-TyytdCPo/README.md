# M17-A061 · 候选、复核和交付三个独立持久断点

新开私有数据库及宿主，分别在提交候选、独立 PASS 和交付落账丢响应后中止。新进程读取原数据库与 WAL，核原键和逐表摘要。候选与审核保持等待，已交付维持终态，无重复调用或交付。首次与生产 WAL 复验分列，以后者判定。

[实际结果](F4-RECEIPT-RECOVERY/attempt-001/result.json) · [清理回执](F4-RECEIPT-RECOVERY/attempt-001/cleanup.json) · [校验清单](F4-RECEIPT-RECOVERY/attempt-001/manifest.json)
