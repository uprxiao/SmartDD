# M17-A062 原作者跨桌面进程续接

在 macOS arm64 使用隔离打包应用 `8af2446020006694dd9d9647c3c62a410ca2f784e5cf69a9f1da6b6513c58a2b`。真实 App、固定 Claude CLI 和原生 JSONL 均参与测试，模型请求仅走本机测试响应。

原 Work 的作者和独立审核首轮正常结算，独立审核记录为 FAIL。通过真实界面暂停并正常退出原桌面进程，核对旧 PID 停止、端口已关和 SQLite 收口。冷开新桌面进程时，原工作、尝试、历史及审核意见均保持。用原 Work 界面继续一次，产生新的原生回合，保留同一作者、Task、委派、原生会话及绑定。原生历史文件保留全部原字节，新回合首条 SDK 输入经旧结束钩子记录引用旧助手消息。CLI 每个进程使用自己的回合计数，因此新的宿主 Turn、物理进程及 JSONL 追加共同证明本次为新回合。首跑驱动把直接引用当作必要条件而退出；根据原 SQLite 和实际 JSONL 离线复核全部条件，保留原失败，未重放业务。检查器对丢失、跨会话和循环父引用保持拒绝。[原驱动失败](COLD-NATIVE-HISTORY/attempt-001/driver-red.txt) · [回执与历史指纹](COLD-NATIVE-HISTORY/attempt-001/result.json)

[旧宿主暂停](COLD-NATIVE-HISTORY/attempt-001/before-exit-original-work-paused.png) · [冷开待继续](COLD-NATIVE-HISTORY/attempt-001/cold-reopened-same-work-before-continue.png) · [复验断言处的实际界面](COLD-NATIVE-HISTORY/attempt-001/failure-current-owned-view.png) · [退出及闭库](COLD-NATIVE-HISTORY/attempt-001/cleanup.json)

原第 2 步通过，整条仍为部分。剩余重点是独立受控任务确证启动未发行后，通过有权入口建立一个明确的新兼容绑定。
