# M17-A040/A085 独立复核收尾前后的上游返工授权

2026-12-09，`feature/0.1.8` 当前暂存源码。HEAD 与 11 项暂存覆盖的 SHA-256 见 [源码基线](source-check.json)。macOS arm64 一文件 **1/1**，失败 0，跳过 0。[原运行日志](run.log) · [Vitest 原 JSON](vitest.json)

先由原作者及独立复核者使 X V1 通过，再经实际交接确认 Y 精确绑定 X V1。Y 作者自己的当前确定性检查通过并由宿主核实收尾。单独的独立复核任务依据 Y 封存文件的冻结段落判据产生 `review-observation: fail`。独立复核者和 Y 作者的 Task 及角色不同，报告、证据和独立 FAIL 回执确实持久化。

- 原独立复核 turn `started` 且原尝试 `active`，同一 FAIL 的选择器为空。负责人申请 X 返工被拒，业务行和事件不变。
- 原独立复核 turn 已 `completed`，但原尝试仍 `active` 且尚未由宿主核安全收尾。同一个选择器继续为空，返工仍被拒，业务行和事件不变。
- 生产宿主以原独立复核尝试核 `native-terminal-verified`（seq 52），同一个 FAIL 才进入选择器并为原 X 及原作者写入唯一的新预约（seq 54）。预约没有发行原生任务。原计划、用户确认稿、X/Y 历史内容和独立 FAIL 回执保持原样。

[实际收据、负例和宿主事件](actual-terminal-independent-review.json) · [X 原件](upstream-x-original.md) · [Y 原件](downstream-y-original.md) · [独立失败报告](independent-fail-report.md)

本轮使用受控 M14 角色、Task/Run/Turn、准入和排空前置。真实核对由产品 `DocumentEvidenceAuthority` 读取实际文件完成。覆盖确定性文档独立复核的宿主 I；未执行真实供应商模型、原生专业 QA 或打包 App 交互。结果供 A040 与 A085 对照，两条正式用例的全层状态由权威账判定。[清场](cleanup.json)
