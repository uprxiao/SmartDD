# M17 普通 Bug 冲突事实和既有评审失败复验

增加两条原合同负例。改前同一候选版的范围正负事实并存仍被分类为普通 Bug；已由条件团队规则审失败的候选，在修复版重新归为普通 Bug 后，原评审错误显示不适用。修正后，同版冲突一律不能判定豁免，另一个旧版本的冲突不影响当前。原失败检查沿用原评审者，当前版通过后才释放后续工作。两条原红均保留。计划服务整体 154 项通过，11 项跳过。TypeScript 检查与新签包 4 项匹配 Electron 回归通过。

开发只覆盖质量消费者和原失败延续。实际普通 Bug 原版复现、正式事实签发、获准原生角色和 E/S 仍按原合同补验。

[实际结果](r28-conflicting-facts-and-preserved-review/attempt-001/result.json) · [清理回执](r28-conflicting-facts-and-preserved-review/attempt-001/cleanup.json) · [校验清单](r28-conflicting-facts-and-preserved-review/attempt-001/manifest.json)
