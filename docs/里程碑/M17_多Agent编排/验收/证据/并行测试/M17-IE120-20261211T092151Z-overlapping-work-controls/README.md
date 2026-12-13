# M17 A010 多工作切换、暂停和取消

首轮真实包和原生资格已就绪，准备计划阶段停在夹具的固定人数判据。原冻结目录实际有五个成员以及两条正确的独立复核关系。原 Work 未开工，无并行控制执行。本批保留原始失败、界面截图和正常退出。 [首轮原结果](WORK-OVERLAP/attempt-001/result.json) · [首轮界面](WORK-OVERLAP/attempt-001/failure-current-owned-view.png)

第二轮在新私有数据根执行前，先用首轮真实原生回执和闭库精确配置重放。新夹具逐一核对当前团队全部成员、修订及两条冻结关系，并限定具体 Work 的作者和复核者。首轮原输入与库字节保留，原输入重放与七个负例通过。 [原输入重放](WORK-OVERLAP/attempt-002/retained-plan-reproduction.json)

第二轮在同一实包核到三个不同成员、进程和实际原生回合同时运行，并通过真实页面切到 W1、W2，再由原群消息打开 W1 原只读历史。现场截图保留原消息和只读状态。驱动把由标题栏单独渲染的只读状态合并到正文区域断言，触发「actual original readonly M14 history timed out; preserving original key without resending.」。当时尚未发出本轮暂停和取消动作。该轮原生测试进程及 App 后续仅按本轮精确身份清理，两端口关闭，带 WAL 的数据库只读完整性检查通过。 [第二轮分层结果](WORK-OVERLAP/attempt-002/result.json) · [退出和闭库](WORK-OVERLAP/attempt-002/cleanup.json)

第三次实包复验拆开标题栏和当前原会话正文断言。三条实际原生回合同场期间，真实页面完成切换工作、原历史、项目往返、暂停 W1 及确认取消 W3。W3 无正式运行，W2 在同一 Task、Run、Turn 产生唯一当前成果并在界面显示。另一项目未被误停止。当前同场使用三条真实 Claude 原生回合和本机确定性响应，F1 的合格 Codex 组合依旧待验。完成界面和进度取证后，夹具丢弃了传给已暂停 W1 的结束标志，导致它继续提出读取请求，宿主按权限拒绝，原排空按正常退出判据未完成。已用原钩子和修正版重放，确认区别。仅清理本轮测试进程，实测端口关闭、闭库完整。 [第三轮结果](WORK-OVERLAP/attempt-003/result.json) · [第三轮退出记录](WORK-OVERLAP/attempt-003/cleanup.json)

[轮次记录](../../../并行测试/轮次/M17-IE120-20261211T092151Z-overlapping-work-controls/轮次记录.json)
