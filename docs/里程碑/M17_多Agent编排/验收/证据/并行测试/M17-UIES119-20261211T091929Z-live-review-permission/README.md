# M17 A030 原审核员撤权与同版恢复

2026-12-11 使用 `feature/0.1.8` 的当前冻结隔离打包 App，在 macOS arm64 通过真实页面发起、受理并交付一项文档 Work。作者与审核员使用独立受管任务及原生会话，真实 Claude CLI 2.1.334 接入私有确定性本机响应端。资格和业务使用同一包、同一私有数据根。保留原系统及业务作用边界。

- 原作者的 V1 由 B 审核为 FAIL，原作者返工产生 V2。B 领取 V2 后，本次真实宿主拒绝旧 V1 引用、错摘要与缺证据的 PASS 请求，原审核及业务计数不变。旧实际 V1 PASS 及自审、错身份、同名 C 和跨 Work 的 B 沿用既有 U/I 证据。
- 在 B 已读到 V2、尚未提交时，仅撤回已核本轮私有目录的搜索权限。该目录 inode 不变，macOS 对真实原路径返回 EACCES。原 B 在同 Task、Run、Turn、Attempt 的后续读取与审批均被宿主拒绝，均无业务作用。恢复同目录权限与原字节后，B 重读当前资料。最终仅 V2 得到 B 的唯一 PASS，确认原生回合安全收尾后才交付，原受理收据及两次独审留账。资格与业务 App 均正常退出，闭库完整性检查通过。
- 当前包补得 A030 的实包 E 和原权限 S 在本机控制环境的实证。F1 的合格 Codex 与另一执行器组合仍待，不增加整条通过数。[断言和原结果摘要](ORIGINAL-REVIEW-PERMISSION/attempt-001/result.json) · [闭库与资源释放](ORIGINAL-REVIEW-PERMISSION/attempt-001/cleanup.json) · [独立复核关系](ORIGINAL-REVIEW-PERMISSION/attempt-001/document-actual-independent-reviewer-relation.png) · [实包最终交付](ORIGINAL-REVIEW-PERMISSION/attempt-001/document-05-visible-original-delivery-and-v2-artifact.png)
- 同一冻结源的 Bot 主进程与页面回归覆盖 25 个文件、349 项，最终 337 通过、0 失败、12 条按原条件跳过。首次五项因沙箱拒绝本机监听失败，另有一项在并行批超过原五秒时限。原六项在保留原时限、获准本机监听的定向串行运行通过，全范围随后同样通过。[三次原结果摘要](BOT-REGRESSION/attempt-001/result.json)

[轮次记录](../../../并行测试/轮次/M17-UIES119-20261211T091929Z-live-review-permission/轮次记录.json)
