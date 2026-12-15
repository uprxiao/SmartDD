# A059 · I500 补充更正

2026-12-15，macOS arm64，d8ce682fd。复核 R496 未发布 Y 候选，非新一轮交付结果。

原 UIE88 的 test_AC04_batch_invalid 将一项、三项元组列为 TypeError。I500 的补充抽样脚本将这两项误判为 ValueError，其历史结果仅说明当时脚本通过。复用 I210 原六项独立脚本，核对候选文件哈希后分别执行作者测试及独立验收。AC03 两者通过。AC04 作者通过，独立验收失败，错误行长度实际抛出 ValueError。该候选不能作为验收通过依据。保留原证据和正式状态。

[原独立脚本](writer/attempt-001/oracle.mjs) · [实测与对照文件哈希](writer/attempt-001/result.json)
