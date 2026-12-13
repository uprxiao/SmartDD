# M17 四 Work 负荷和 M18 B042 交叉验收

用同签包、真实业务和两项目验证原四档负荷及同场复核、返工、取消。尚未取得真实结果。

# 四 Work 档及 B042 联验入口就绪

P1 三条工作保持 B042 原工作和取消判据，第二条工作增加真实可逐行复核的数据核验。P2 一条工作包含三笔原请求，另从普通任务入口提交 Q。两个项目的原等待、吞吐和资源指标按 A057 采集。已在私有环境验证当前签包、SQL、页面表达式和反例。未启动 App 或模型，正式验收状态保持部分。

[实际结果](four-work-real-load-and-b042/attempt-001/result.json) · [清理回执](four-work-real-load-and-b042/attempt-001/cleanup.json) · [校验清单](four-work-real-load-and-b042/attempt-001/manifest.json)
# 四 Work 真机数据与原取消缺项

四项从真实界面受理，两个稳定作者分别完成四笔和三笔。第二项目 90 条封存记录逐笔通过。实际跨项目并行最长 92.492 秒，普通 Q 与 P1 原作者重叠 3.553 秒。W3 在 W2 实际领取后才进入等候，后来实际领发，未取消。W1 的实际独审 FAIL 后由同作者产出原 V2，V2 独审尚未受理。W2 和 P2 已交付，另外两条保留原业务状态。29 个原生回合全部结束，隔离 App 正常退出。共享争用和八档待测。

[实际结果](four-work-real-load-and-b042/attempt-002/result.json) · [清理回执](four-work-real-load-and-b042/attempt-002/cleanup.json) · [校验清单](four-work-real-load-and-b042/attempt-002/manifest.json)
