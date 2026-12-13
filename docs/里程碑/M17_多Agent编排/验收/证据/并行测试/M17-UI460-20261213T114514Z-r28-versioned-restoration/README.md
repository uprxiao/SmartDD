# M17 R460 普通 Bug 的原版复现与精确修复验证

# 实际复现关联、恢复验证与原子性

只有同一 Work 中研发实际消费的当前缺陷、原独立 QA 已登记回执及同一 Git 基线可以生成当前版复现事实。错目标、错基线、错角色、跨 Work、旧缺陷与未登记原件均拒绝复用。确切修复提交使用冻结的独立复测配方，由宿主另行执行。包内 Node、真实 Git 和真实 SQLite 覆盖恢复通过、尚未恢复、检测器变更拦截、同事务归档失败回滚四种结果。

首次其中两项停于原生运行器启动核对。在同一签名包上单独复跑，两项均完成。仍使用受控角色来源，恢复验证步骤不替代正式独立 QA 复测，原 E/S 和有界差异仍需实测。

[实际结果](r28-reproduction-and-restoration/attempt-001/result.json) · [清理回执](r28-reproduction-and-restoration/attempt-001/cleanup.json) · [校验清单](r28-reproduction-and-restoration/attempt-001/manifest.json)
