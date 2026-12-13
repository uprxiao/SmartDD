# A002、B021 · 汇总必须等原专业通知收件

已复现实包中的提前汇总。专业通知三条未发、只欠一条答复、仍在执行、完成但未释放，以及结论未知五个场景，旧实现错误保存新版。现在核具体通知、专业成员、原 Task/Run/Turn 和已释放的原准入后，才允许负责人生成新版。负责人的镜像通知仍可作为原汇总回合，主动修订仍按原规则取消旧未发。当前定向测试与关联回归、主进程类型检查完成。

[实际结果](preparation-settled-notes/attempt-001/result.json) · [清理回执](preparation-settled-notes/attempt-001/cleanup.json) · [校验清单](preparation-settled-notes/attempt-001/manifest.json)
