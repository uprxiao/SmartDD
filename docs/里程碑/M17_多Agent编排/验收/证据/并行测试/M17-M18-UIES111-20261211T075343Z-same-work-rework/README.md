# 原工作返工与默认目录权限复验

本轮复用 `feature/0.1.8` 隔离包，Git 基线 `8acea80a7f27a85499dd20c9b18f88c815c0c067`，ASAR `6c6cf37303277b225bbc2534d965730290046ddcbb0c5ed83e8e461694e2d7dc`。环境为 macOS 26.6.1 arm64。轮次从同一原工作实测接续。仅新增验收记录，未重建生产包。

## M17-A033 · 默认只读目录

同一个授权 Work、独立 QA Task 和冻结 Git 提交的必要测试，在实际 macOS 隔离执行中对 `0500` 默认目录调用 `access(W_OK)`，系统返回 `EPERM`，该用例退出 `73`。生产验证回执判 `fail`，拒绝登记受阻，原明确失败计数保持零。原许可已排空，当前同版复验入口仍拒绝。

同一批准环境和冻结配方在 `0700` 私有目录的独立运行器对照中通过两项测试，并回读真实结果。原 Work 没有新增复验收据。现有批准材料缺少可由宿主在测试执行前验证的输出目录前置条件，后续可沿用 D21 的宿主探针做法，在原授权范围内区分环境受阻与业务失败。此条仍为部分。[正式红测](A033-DEFAULT-CWD/attempt-001/formal-red.txt) · [同工作正反结果](A033-DEFAULT-CWD/attempt-001/result.json) · [闭库](A033-DEFAULT-CWD/attempt-001/cleanup.json)

## M18-B038 · 原会话返工与旧版失效

旧 V1 的确定性缺陷为每箱 9 件，独立审核员提交 FAIL。原作者同 Task、同原生会话在新回合提交 V2 的 7 件，原审核员独立取得 V2 PASS。宿主事件 `artifact-input-stale` 序号 100 对应实际消费 V1 的审核尝试，V2 为唯一有效版本，交付收据只发生一次。原生流程使用锁定 Claude 及本机受控应答。实际供应商自然返工与专业判决由原 DEV41 另证。[DEV41 真实供应商证据](../../M17-M18_DEV41_20261208/README.md) · [同工作原记录](B038-SAME-WORK/attempt-005/result.json)

当前隔离实包执行 13 次真实界面输入。打开同一 Work 的旧审核尝试，核对下游原交接 V1 摘要并展开原 FAIL。V1 原件完整加载到只读编辑器，正文 SHA 对齐。返回 V2 后，实际审核 PASS 及唯一交付可见。正常退出后，四条原尝试、两份原判决、原过期事件与唯一交付闭库复核一致。当前四项定向 U/I 回归全部通过，B038 整条按原基线通过。[旧审核](B038-SAME-WORK/attempt-005/b038-01-old-downstream-and-original-fail.png) · [V1 原件](B038-SAME-WORK/attempt-005/b038-02-original-v1-read-only.png) · [V2 及唯一交付](B038-SAME-WORK/attempt-005/b038-03-restored-current-v2-pass.png)

早期尝试因克隆缺少原存储身份未出现窗口，另两次保留了任务摘要字段和长时间线滚动定位的驱动失败。补齐原物理存储标识并修正驱动后复用同包完成。[失败与修正](B038-SAME-WORK/attempt-005/fixture-and-driver-failures.json) · [退出和对账](B038-SAME-WORK/attempt-005/cleanup.json)
