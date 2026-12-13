# 原作者首次 Git 基线与原生历史复验

`feature/0.1.8`，macOS 26.6.1 arm64，Git 基线 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。最终隔离包 ASAR `8af2446020006694dd9d9647c3c62a410ca2f784e5cf69a9f1da6b6513c58a2b`，编译产物与实际归档哈希一致。

## M17-A038 · 原受理 Git 基线

真实 Git 红测复现首次作者准备时的问题。原工作副本虽干净，`HEAD` 被移到另一后继提交后，宿主仍按这个提交准备了作者环境。现首次准备与重读原准备收据均要求基线等于 M14 原受理提交。回归确认两个漂移分支停在正式原生发行前，回到原合法提交后复用同一准备收据。最终 67 项定向测试和两层类型检查通过。[原红测](ORIGINAL-WRITER-BASE/attempt-001/red.txt) · [修复证据](ORIGINAL-WRITER-BASE/attempt-001/result.json)

从前一隔离包复跑 20 项 F2 测试。真实 Git 后票在原前票实际合入前等待，合入后领取新基线。旧版成果被拒，新版材料同一请求只登记一次。完整六份配方的正式入口仍缺作者原生资格，故原 Work 没有签发。移除独立 QA 配方的对照另行明确拒绝。实际 Git 与持久化使用隔离真实宿主，角色授权及后票开始使用受控载体。A038 仍为部分。[Git 与前置证据](ORIGINAL-WRITER-BASE/attempt-001/result.json) · [闭库](ORIGINAL-WRITER-BASE/attempt-001/cleanup.json)

新隔离包已正常打开到主界面，按原进程退出，返回码 0，SQLite WAL 和 SHM 均已收口。[启动检查](ORIGINAL-WRITER-BASE/attempt-001/package-startup.json)

## M17-A062 · 会话握手与持久历史

当前独立 I 复跑 16 项，覆盖原绑定保留、空历史或未知、失配续接及同键保护。对照 UIES104 的真实作者，两个作者回合共享 Task、绑定和持久原生会话，但均由同一桌面宿主执行。新宿主只读核原历史。跨桌面宿主的真实作者续接及明确兼容绑定仍待，A062 保存部分。[独立 I 及原生历史核对](ORIGINAL-NATIVE-HISTORY/attempt-001/result.json)
