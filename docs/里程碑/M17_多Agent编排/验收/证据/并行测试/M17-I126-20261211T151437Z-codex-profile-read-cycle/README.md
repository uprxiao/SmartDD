# M17-A089 第二个 Codex 模型的原读取周期

在 macOS arm64 的隔离实包中，以独立官方订阅核对 `gpt-6.1-sol/high`。原生首轮读取当前合同与必要输入，再次读取当前合同后直接提交。宿主以缺少新周期的必要输入拒绝提交，原生回合及 App 均正常退出，资格记录终态失败，未产生正式 Work。上一个构建中的同类顺序仍保留。 [实际拒绝与原生调用顺序](A089/attempt-001/original-read-cycle-rejection.json)

真实 Work 的冻结角色已包含读取周期说明，原资格的合成角色只列出调用顺序。已在同一合成资格角色中说明刷新当前合同会开启新周期，原生压缩后也必须重新读取当前合同和必要输入。授权、原生压缩判据及证据构造保持原规定。读取门、资格和订阅接线的 73 项回归及 Node、Web 类型检查通过。正式 Work 仍需按两个目标完成现行 I/S。 [回归及源码校验](A089/attempt-002/read-cycle-regression.json)

新 macOS arm64 实包的 ASAR、原生组件及冻结输入已核验，六项原生冒烟全部通过。已以独立订阅复验第二个模型。 [新实包验证](A089/attempt-003/rebuilt-package-verification.json)

修复实包上的 `gpt-6.1-sol/high` 真实隔离资格通过。真实七个模型回合、七次合成提交，独立核同一会话的自然自动压缩和手动压缩、旧读取失效、重读以及冷恢复。两个原执行器与 App 正常退出。A089 正式用例仍等待同一业务验收合同和 I/S 证据。[实际原生资格回执](A089/attempt-004/exact-live-subscription-profile-qualification.json)
