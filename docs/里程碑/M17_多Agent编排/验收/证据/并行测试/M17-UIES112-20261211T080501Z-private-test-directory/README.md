# M17-A033 默认只读与同版本复验

`feature/0.1.8`，macOS 26.6.1 arm64。Git 基线 `8acea80a7f27a85499dd20c9b18f88c815c0c067`，隔离包 ASAR `e327f7e31316ea7fa3b3d9cbd6cb336df5090e2c7334d1ac83661416cdd3efc5`。锁定 Node 与前包字节一致，实际配方以新包的解释器路径受理。用例按 F4 使用独立受控角色，文件系统拒绝、测试进程、Git 快照、宿主受理与实际页面均取真实证据。

原红测中必要用例在只读环境退出，宿主误以实际测试输出不符记录为 `fail`，因此无法登记环境受阻。现冻结配方可声明需可写工作目录，宿主在候选启动前用锁定 Node 和固定脚本核准各用例的私有目录。旧配方继续使用只读快照。明确的业务输出不符保留原失败判定。[原合同红测](../M17-M18-UIES111-20261211T075343Z-same-work-rework/A033-DEFAULT-CWD/attempt-001/formal-red.txt)

1. 同一原 Work、独立 QA Task 和候选 SHA 上，默认候选目录确实只读。临时收紧本次已获准目录后，宿主固定探针实际返回 `EACCES`，候选发行量为零。原审核登记 `BLOCKED`，明确业务失败计数为零，作者 V1 保留。当前实包核具体原因、版本、独立成员和原收据。[受阻界面](PRIVATE-CWD/attempt-002/a033-blocked-current-verified.png)
2. 原许可和资源均排空，通知与预算完成。恢复相同目录的实际权限并以现行授权复验，同一审核员、同一 Task 与原生绑定在新 Turn 对同一 SHA 通过两个实际测试。当前实包核原 `BLOCKED` 和新 `PASS`，仍在原作者 V1 下，闭库对账数一致。[复验界面](PRIVATE-CWD/attempt-002/a033-restored-current-verified.png)
3. 独立业务失败对照实际执行两个冻结用例，其中一项实际输出不符，保留单个 `FAIL` 和一次失败计数。改报受阻及环境复验均被拒。前置文件缺失的原结果继续适用，处理该条件的冻结 Git 树代码与前一已审包逐字一致。[前置缺项及原证据](../M17-IES34-20261209T213808Z-review-history-and-wire-controls/README.md)

最终源码通过主进程和渲染进程类型检查及 12 项定向回归。前一源码切片的 146 项相关测试通过，11 项原有跳过。早期正式驱动因进程观测未保留原 Node promisify 协议，止于隔离库初始化。修正驱动后完成双分支与实包，生产包继续沿用最终快照。两份真实验收 App 正常退出，原验证运行资源均已释放。[本轮结果](PRIVATE-CWD/attempt-002/result.json) · [清场](PRIVATE-CWD/attempt-002/cleanup.json)

**M17-A033 通过（原基线）。**
