# DEV46：B024 取消／撤回业务场景离线真实 App（2026-12-08）

根据 [业务分组 DEV42](../M17-M18_DEV42_20261208/README.md)，不再重复供应商资格和准备，用 [DEV44 同一冻结包及源清单](../M17-M18_DEV44_20261208/README.md)。依据原 B024 U/I/E 合同，配合 [A014 原双连接受理/撤回竞争及真实 E](../M17-M18_DEV23_20261208/DEV23-E-history-A-ready/formal-adjudication-and-p0.json) 补真实页面与状态。私有新 HOME/userData、两项目、五 Work；仅通过实际生产服务预置受控资格等非被测前置；无真实 native/Profile/供应商、无凭据。首个 fixture 因私有前置目录缺失 ENOENT 失败；保留原文件与结果。新独立根仅补该目录，fixture 1/1 通过；无预制被测 UI 动作。

[原准备凭据](fixture/fixture-result.json)、[实际驱动](fixture/driver-b024.mjs)、[原真实结果](actual/result.json) 以及 [退出后独立只读核对](actual/final-readonly-adjudication.json)：

| 原 B024 层级判据 | 实际观察 |
|---|---|
| 已知 prepared 原请求撤回 | 新打包 App 实际点击「撤回准备」；原请求键、prepareId、intentDigest 不变；原唯一 receipt 变 rejected/withdrawn，无 Run；原确认/撤回按钮消失，按原拒回执重新预检可用；独立 D 原未终结键不变。 |
| 已受理原 Work | 页面实际显示同原 accepted 请求及唯一同原 Run；「工作信息」内真实填写控制原因并点击「取消并等待原收尾」；工作决策表新增唯一原用户 cancel 收据，pendingDrain=true、state=paused，仍是同原 Run/Work，未把无外部事实冒作实际物理停止。 |
| 未受理草案 | 实际群入口新建、填写、保存；原 V1、内容和唯一 Work 持久，仍 draft，无 Run、预检或执行。因「取消工作」须独立真实应用确认，当前尚未执行该确认，不能判已取消。 |
| 重开历史 | 两个真实隔离 App 各自正常退出0；同物理库重开显示原 withdrawn 收据、需明确新预检而非继续/重新确认；原 accepted/cancel decision 仍同原 Run，无新增真实执行；新 draft 原内容与取消入口仍可见。 |

六个原驱动子步真实通过；原脚本退出后 sqlite3 -readonly 因 WAL/SHM 已不存在报 14，最终尾未写，原 stdout、exit1 完整保留；两个原 ChildProcess 已 exit0、renderer error=0，独立只读 immutable URI 在明确无 WAL/SHM 且物理 inode 不变后再次逐项读取原库，6 步保存的结果及全部业务表计数吻合。最终 6 Work（新增一 draft）、原 1 controlled accepted Run、prep 7、原 controlled native 已终结行 5/active 0、attempt 0、delegation 0、secrets 0；无新增 Agent Task、native Run 或真实外发。

未执行草案确认后真正取消、重开已取消无法继续。未知受理/撤回竞争沿用限定 U/I 原证，未制造新真实供应商或物理 drain。此轮不改变整条 B024 部分状态；剩余确认/真实历史等按本人/系统步骤集中处理。所有截图为真实隔离 App；无数据库、HOME 或密钥归档。[内容清单](manifest.json)。
