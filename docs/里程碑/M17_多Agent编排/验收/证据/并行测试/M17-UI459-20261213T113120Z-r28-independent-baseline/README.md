# M17 R459 普通 Bug 的独立 QA 原版复现

# 实际复现、绑定与放行

Work 受理时保留原 Git 提交和对象库身份。配方须绑定独立 QA 的只读前置任务及准确缺陷产出，研发消费该前置，后续复测仍由同一 QA 使用同一已确认检测器配置。真实 Git 与包内 Node 验证保留已确认红证和另一种失败，重放原键只读收据，Git 身份漂移拒用。真实本地 SQLite 对照只在原版复现回执通过时放行下游，通用验证、复现失败与缺原结果均不能放行。

实际 Git/运行器使用独立合成工程和受控角色绑定。证据覆盖 U/I，尚待接到准确修复候选并完成真实角色的 E/S。包内生产文件与当前源一致，定向测试夹具在签名后修正。

[实际结果](independent-original-bug-baseline/attempt-001/result.json) · [清理回执](independent-original-bug-baseline/attempt-001/cleanup.json) · [校验清单](independent-original-bug-baseline/attempt-001/manifest.json)

## 同轮扩大回归

四个相关测试文件，195 项通过，11 项按原配置跳过。

[扩大回归](independent-original-bug-baseline/attempt-001/broader-regression.json)
