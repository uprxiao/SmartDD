# 原任务返工重新排队及取消等待项的预检

已核当前包、真实取消入口、原复核失败与同一作者同一 Task 返工。实包仍需核 W2 真领取、返工按原队列再次领取、W3 作者从未发行及原 W2 未中断。W3 的原负责人派队回合单独取证。

[实际结果](actual-review-rework-with-slot/attempt-001/result.json) · [清理回执](actual-review-rework-with-slot/attempt-001/cleanup.json) · [校验清单](actual-review-rework-with-slot/attempt-001/manifest.json)
# B042 保留原窗口失败，A054 实际放槽取证

原作者提交 V1 后仍在运行，名额继续为 claimed。独立本机观察核对了实际 PID 的启动身份。原进程及工具资源完成排空后，宿主释放同一个准入。W2 由原队列真实领取。驱动要求 W3 在 W1 释放前已完成作者排队，本次 W3 实际晚于释放点，在 W2 领取前排队。驱动停止后保留原现场。W3 后续自然领取，无取消判据。本轮其他原生回合继续。

[实际结果](actual-review-rework-with-slot/attempt-002/result.json) · [清理回执](actual-review-rework-with-slot/attempt-002/cleanup.json) · [校验清单](actual-review-rework-with-slot/attempt-002/manifest.json)
# M17 A054 正式通过，M18 B042 保留等待项缺证

实际签名 App 中，A 的 V1 已提交时原 PID 仍运行且占有名额。核实原进程、子进程和业务调用排空后，宿主释放该名额，W2 才领取，W1 的独立 B 复核在真实窗口继续。B 对原 V1 给出真实 FAIL，负责人在同一 Work、原任务和委派登记唯一业务返工。原作者使用新 Attempt 和新原生回合沿同一队列领取，W2、W3 均已按其原顺序释放。三条现行 U/I 专项通过。B042 所需的 W3 等待中取消未发生，后续任务和测试实例收尾正在另行观察。

[实际结果](actual-review-rework-with-slot/attempt-003/result.json) · [清理回执](actual-review-rework-with-slot/attempt-003/cleanup.json) · [校验清单](actual-review-rework-with-slot/attempt-003/manifest.json)
# A054 与 B042 原隔离 App 正常收尾

原隔离 App 的 20 个真实回合全部完成，20 条实际准入释放。一次正常退出请求获确认，两个原监听停止，内核记录原进程 code 0，闭库完整性通过。结束的是已写完结果的测试观察器，App 沿正常流程退出。A054 同一原任务的完整返工链闭库复核通过。B042 未对已领取的 W3 发取消请求，保留原用例的部分状态。

[实际结果](actual-review-rework-with-slot/attempt-004/result.json) · [清理回执](actual-review-rework-with-slot/attempt-004/cleanup.json) · [校验清单](actual-review-rework-with-slot/attempt-004/manifest.json)
