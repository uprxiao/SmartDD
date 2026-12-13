# M17-A089 原 Codex 订阅续核

上轮实包中，GPT‑6.1‑Sol/high 已收原生手动压缩回执并重读正式 Work。订阅状态观测到期后，成果提交被宿主在执行前拒绝，交付门缺成果。闭库保留原回执。 [上轮结果](../M17-IES131-20261211T165750Z-formal-manual-subscription/README.md)

在已获准的原任务准入、手动压缩和宿主工具入口，按冻结 Profile、模型与档位复核同一真实订阅资格。续核完成后，重新检查原 Task、Run、回合、角色或工作版本。账号、执行器或配置变化仍由原保护拒绝。受控回归复现到期后提交失败，并核实同一回合续核后只写一份 V1。另覆盖账号变化、续核期间原回合结束、排队后取消和并发续核原请求收据。资格探针覆盖原生手动压缩完整的回执等待窗口。 [回归证据](A089/attempt-001/renewal-controlled-regression.json)

修复包签名、宿主与界面入口、六项原生冒烟已核。GPT‑6.1‑Sol/high 在当前实包上通过真实官方订阅资格，正式 Work 在原会话手动压缩后重读当前合同及完整附件。运行超过五分钟后提交两份 V1，通过两项原文档校验，原节点派发一次，最终取得唯一交付回执。GPT‑6.2‑Sol/high 的相应样本仍待补齐。已交付的隔离 App 正常退出超时，经核对为空闲后清理，闭库对账通过。 [清理记录](A089/attempt-003/isolated-owner-cleanup.json) · [跨边界真实交付](A089/attempt-003/real-work-crosses-renewal-boundary.json) · [实包验证](A089/attempt-002/isolated-package-verification.json) · [资格回执](A089/attempt-002/current-real-qualification.json)

首个自然压缩样本的长消息在登记前触发群消息 64 KiB 字节边界。保留界面拒绝和原 Work，闭库确认该长消息零原生发行。下一独立 Work 按 64 KiB 字节上限分批使用正常消息入口，保留全部原同轮自然压缩判据。 [原拒绝](A089/attempt-004/oversize-natural-work-input.json) · [闭库复核](A089/attempt-004/isolated-owner-cleanup.json)

分批样本在第九批由 GPT‑6.1‑Sol/high 原生触发自然压缩，完成回执与开始回执对应同一压缩项及原生回合。宿主在压缩开始时记录读取失效，压缩完成后，同一角色和绑定实际重读当前合同、完整原附件并经前置门执行，原节点只派发一次，两份 V1、两项文档校验及唯一交付回执均已对账。驱动等待超时后，原回合继续完成，未重发消息或补交成果。隔离实例正常退出超时，确认空闲后清理原进程，并闭库复核唯一交付。同一实包上的 GPT‑6.2‑Sol/high 已通过真实订阅资格复核并启动独立正式 Work 自然压缩样本。A089 保持部分。 [同轮原生事件与读写证据](A089/attempt-005/formal-natural-same-turn.json) · [闭库复核](A089/attempt-005/isolated-owner-cleanup.json)

GPT‑6.2‑Sol/high 的资格探针已核原生手动和自然压缩、重读与同线程恢复。该回执只证明已核订阅及宿主专用范围。资格实例的正常退出超时，核空闲清理后的数据库和原回执均复核通过。 [当前包 6.2 资格回执](A089/attempt-006/current-real-qualification-62.json)

另从 6.1 自然样本的原生历史核对了压缩前后同一回合的模型与档位。冻结角色和固定读取入口的 developer 消息字节一致，实际合同和附件重读及后续动作仍由宿主回执证明。补证基于原样本，未重跑。 [6.1 自然样本原生历史](A089/attempt-007/formal-natural-retained-static-role-61.json)

同样复核了当前包 6.1 手动样本与上轮包 6.2 手动样本各自的冻结角色、固定入口、原生会话和真实模型档位。证据按原包版本归档。 [当前包 6.1 手动历史](A089/attempt-007/formal-manual-retained-static-role-61.json) · [上轮包 6.2 手动历史](A089/attempt-007/formal-manual-retained-static-role-62-prior-package.json)

GPT‑6.2‑Sol/high 正式 Work 的第十批输入在原回合首次读取合同前发生原生自然压缩。同一原生回合的冻结角色和固定入口完整保留，压缩完成后重读当期合同和原件才获得前置动作回执。原节点只派发一次，两份 V1、两项文档校验及唯一交付已对账。驱动误要求当前回合先有一份读取再被撤销，引发断言失败。保留原失败且未重发，依据原生历史和实际 SQLite 回执补证。 [同轮业务与交付](A089/attempt-008/formal-natural-same-turn-62.json) · [6.2 原生历史](A089/attempt-008/formal-natural-retained-static-role-62.json) · [驱动与原业务对账](A089/attempt-008/driver-assertion-and-reconciliation.json) · [闭库复核](A089/attempt-008/isolated-owner-cleanup.json)

当前实包上的 GPT‑6.2‑Sol/high 正式手动样本已取得原生完成回执。同一冻结绑定重读当期合同与完整附件后，原节点一次派发、两份 V1、两项文档校验和唯一交付均核实。原生历史中冻结角色和固定读取入口保持一致。 [当前包 6.2 手动 Work](A089/attempt-010/formal-manual-work-62.json) · [原生历史](A089/attempt-010/formal-manual-retained-static-role-62.json) · [闭库复核](A089/attempt-010/isolated-owner-cleanup.json)

新增两条受控宿主集成用例，验证原读取失效、合同外成果拒绝、已完成原键仅返回原有 V1、原生任务终态未知时仅核对已有记录且不重发。定向两条通过，相关四个测试文件通过 240 项，跳过 11 项。反向用例使用受控原生回合，还有正式原生权限及操作状态的复验缺项。 [集成回归](A089/attempt-009/post-compaction-host-integration.json)

复用当前签名包的桥接资源，用真实 Codex 0.173.0 与隔离本机合成响应验证压缩组及无压缩对照。压缩组的旧版本被拒，两组都拒重复提交并各物化一份当前成果。两个原生运行正常退出，八个桥进程逐一核对已停止。正式订阅配置的合同校验反向样本另已启动。 [原生对照复验](A089/attempt-011/current-native-gate-and-replay.json)

GPT‑6.2‑Sol/high 正式合同反向样本中，模型先完成当前合同及必要原件读取，再准备并派发原节点。它明确指出未登记的成果键不在授权范围，原生请求里没有该成果的提交。一次原派发、原键查询、两份 V1、两项文档校验及唯一交付均有实际回执。两个预期反向请求均未实际送到宿主，保留为未覆盖。 [正式合同样本回执](A089/attempt-012/official-62-scope-coverage.json) · [闭库复核](A089/attempt-012/isolated-owner-cleanup.json)
