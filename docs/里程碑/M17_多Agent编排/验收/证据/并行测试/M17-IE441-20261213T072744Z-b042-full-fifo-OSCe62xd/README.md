# M18 B042 原业务队列及待领取取消复验

补验 R436、R439 尚未同场满足的等候窗口。用全新合成业务扩大实际独立对账与审查工作量，保留既有判据及自然排队顺序。

# B042 私有驱动预检

离线核对两版 W1 的逐笔内容和同一数据摘要、W2 批次原证、事件窗口正负例及界面表达式。此次未启动 App、数据库或实际模型。原未满足的等待取消仍为部分。

[实际结果](exact-real-review-requeue-and-waiting-cancel/attempt-001/result.json) · [清理回执](exact-real-review-requeue-and-waiting-cancel/attempt-001/cleanup.json) · [校验清单](exact-real-review-requeue-and-waiting-cancel/attempt-001/manifest.json)
# B042 原双等待通过，取消窗口未成立

W2 与 W3 已在同一稳定作者队列实测等待。W1 物理安全放槽后 W2 先领取，W2 与 W1 的独立复核实测重叠 122.546 秒。驱动 70 秒观察先超时，接回原实例时 W2 已结束、W3 自然领取。独立 B 最终确实拒绝 V1，发生在 W3 已领取之后。守卫因此在取消点击前停止，全场零取消决定。正式结果仍为部分，原生工作继续安全收尾。

[实际结果](exact-real-review-requeue-and-waiting-cancel/attempt-002/result.json) · [清理回执](exact-real-review-requeue-and-waiting-cancel/attempt-002/cleanup.json) · [校验清单](exact-real-review-requeue-and-waiting-cancel/attempt-002/manifest.json)
# B042 原隔离实例正常退出

停止后核对原 App 的内核退出码 0、原生子进程退出、两本机端口关闭和原数据库完整性。退出之前观察到旧测试驱动的回环调试连接仍保持，退出已获 App 确认并且数据库已关闭后，仅清理原已结束的测试驱动。证据继续保留。实际队列先后及独立审核已核，原待取消场景仍缺。

[实际结果](exact-real-review-requeue-and-waiting-cancel/attempt-003/result.json) · [清理回执](exact-real-review-requeue-and-waiting-cancel/attempt-003/cleanup.json) · [校验清单](exact-real-review-requeue-and-waiting-cancel/attempt-003/manifest.json)
