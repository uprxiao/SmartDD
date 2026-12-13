# 冻结签包同源的数字员工集中回归

冻结源码下主进程、数字员工界面及相邻 Codex/任务服务回归共 32 文件、729 项。首次默认沙箱禁止 127.0.0.1 临时监听。独立 Node 监听探针实测 EPERM，接着仅补跑原五个确切测试，五项通过。原 12 项因 macOS 原生候选开关默认跳过，采用同一生产源码和新合成夹具按原测试要求实跑，全部通过。按文件和用例完整标题关联三份报告，729 项均取得实际通过结果，正式用例单独归账。

[实际结果](frozen-bot-regression/attempt-001/result.json) · [清理回执](frozen-bot-regression/attempt-001/cleanup.json) · [校验清单](frozen-bot-regression/attempt-001/manifest.json)
