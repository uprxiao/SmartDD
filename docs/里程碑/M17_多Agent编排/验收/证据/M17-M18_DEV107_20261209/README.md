# DEV107 · 真 App 原生选择前置修正（2026-12-09）

沿用 M17 优先和按业务场景分组、R1.0/T2.0/A2.0。此次不改任何生产源、原判据、评审范围或原型；复用 [DEV106 冻结包](../M17-M18_DEV106_20261209/README.md)，源清单 SHA 362ae174a2ea9638aff308944203a73dfb281c97c7761d071e8c0ab478c5c9b0，实包 asar SHA 11be45ba772c3acf8b1e175ce1f18317618bd1d12e5c28a395ef3709b9446439，实际程序 SHA 6419116326526200c0d090819f1566a871d57019037a7796d5b29ad587dc747b。

- [DEV43](../M17-M18_DEV43_20261208/README.md) 原查 BrowserWindow.getAllWindows() 的真实结果为零，原失败完整保留。当前生产窗口实际是 BaseWindow + WebContentsView。新独立测试驱动以公开 BaseWindow/子 WebContents API 验证准确 renderer URL、原 PID/owner、target id、隔离 HOME/userData、窗口可见且位于有效显示器，真实焦点稳定 3101ms 后交接。
- [原生输入记录](native-model-filter-preflight/native-cua-observations.md)：真实 CUA 打开模型筛选，菜单中真实选择 Opus，实际 AX 过滤列表及同源 CDP 值一致；无 DOM 模拟/直接 store 修改，未调整 OS 权限。[原测试驱动](native-model-filter-preflight/driver.mjs) · [真实结果](native-model-filter-preflight/actual/result.json) · [选择前](native-model-filter-preflight/actual/01-actual-ready.png) · [选择后](native-model-filter-preflight/actual/02-actual-selection.png)。
- PID20265 正常退出 0、原 PID 无残留，renderer 错误 0；关闭后独立只读数据库 quick_check=ok，所有核对业务表前后行数相同，Provider/secret/Work/Task 均 0。[独立物理行数核对](native-model-filter-preflight/closed-private-db-audit.json)。
- 此验证只解除真正的原生选择共用前置，不是实际目标连接/模型执行/方法权限或任何原整条通过。B003/B010/B006/B007 的真实业务验收按原判据继续，不能把这一项重复计入通过数。

## B003/B010 同业务组后继备验与真实系统授权等待

- 原 [DEV40](../M17-M18_DEV40_20261208/README.md) B003 真实 I 及 B010 六官方摘要授权真实 I、原 [DEV25](../M17-M18_DEV25_20261208/README.md) 实际 P1→P2 正向复制及旧已受理历史保留证据继续有效，绝不重发原未知。当前新批次顺序是先 B010 只读官方目录草稿取消、再 B003 两个不同合成 Bot 草稿和显式副本。真实 App 自有当前 Profile 尚待当前明确提供；一次新的合成协议检查和三个新的纯文字意图固定，不把纯草稿当原生资格。四个实际调用未发生。
- 真实输入前独立核对 DEV106 源、包、六官方摘要、对应 schema 及两固定 Bot 请求；[精确授权合同](draft-e-business-batch/base-contract.json)、[形状预检](draft-e-business-batch/guard-preflight.json)、[原 schema 规范化小验证](draft-e-business-batch/candidate-normalization-preflight.json)。只允许此前明确同意的五字段和恰六 official 模板，后续新增本地副本不可被意外带入目录；原始候选摘要与规范化 UI 草稿摘要分别核。所有阶段从唯一 ingress 原子保留、原请求体检查及安全响应分账：无通用外发通道，不写/传真实凭据、正文或真实项目。
- v1 实包已运行但未出本地前置：新夹具误将正常应用安装/激活/UI 生命周期租约当执行资源，首断言红，保留 [原结果](draft-e-business-batch/v1-startup-driver-red/actual/result.json) 和 [实际无业务外部请求](draft-e-business-batch/v1-startup-driver-red/relay-receipt.json)。两个已退出独立实包物理库均为 normal infra 38 租约与 23 操作，业务运行类租约/操作 0；[原证根因](draft-e-business-batch/v2-keychain-precondition/infra-correction-preflight.json)。修正 driver 分别观察原种类与退出状态，不改生产源、任何准入或安全判据。
- v2 实际 App PID82584 使用精确独立新 HOME/userData/目标；成功通过真实本地产品服务准备 P1/P2、P1 三个官方成员和精确主架→独立架构师关系、一条真实历史已取消草稿、私有和团队合成记忆。此为验收前置，不是用户 UI 操作或已受理真实旧 Work；原 DEV25 的强前置不能被替代。随后第一次实际独立 Provider 保存的 IPC 70s 超时，真实 CUA 只读观察亦超时，未发原生输入。对原实际 App 准确 PID 的只读采样 [系统授权等待函数栈安全投影](draft-e-business-batch/v2-keychain-precondition/owned-system-authorization-stack-projection.json) 证明 Keychain item creation→default login authorization UI→AuthorizationCopyRights→同步 IPC 等待；具体屏幕弹窗未观察到，不猜权限按钮，不操作系统密码、钥匙串或审批、不以其它方案规避。失败时未发出实际协议检查或任何草稿；此处须本人在准确隔离 App 的原生系统授权交互完成后另验。 
- 保留 [v2 原驱动实际失败/退出不正常](draft-e-business-batch/v2-keychain-precondition/actual/result.json)；正常退出未获证明，原兜底时 PID 尚有过渡状态。后验同准确 App/relay PID、私有包路径全部子进程及监听均不存在；[独立后验](draft-e-business-batch/v2-keychain-precondition/poststop-readonly-audit.json) 在原现存 WAL 的只读方式 quick_check=ok，Provider/Profile/secret/原生资格/WorkRun/Task 0，原 P1 三成员、cancelled 历史 Work 1、两记忆不冒正式运行，6 官方原件；38 原基础设施租约最终均 released，23 操作 committed。两轮 relay 正常退出且外部发行均为 0。无任何响应/生成草稿、复制或保存的新实际 E 闭合。
- B003、B010、B006、B007 与 M17 共用实际配置前置：模型过滤真实原生路径现在可用；真实授权连接及合格执行器、方法、实际业务仍缺。与已有原判据分账，新增正式整例通过 0。下一真人前置集中处理真实系统安全授权和隔离订阅登录，未获本人真实操作不反复启动该失败组。未安装日常 App、改权限、写入真实凭据、提交、推送或发布。

独立 [原合同与同源核对](independent-contract-review/review.md) · [两个真实前置失败 WAL-aware 独立裁决](independent-wal-aware-review/adjudication.md) · [安全证据白名单](independent-wal-aware-review/safe-archive-whitelist.json)。原三物理文件前后字节、dev/inode/size 一致；原未 checkpoint，未改写。
原独立观察器误用 immutable 主库只见旧 checkpoint 的 [原审核红](independent-wal-aware-review/initial-readonly-audit-red.json) 同样保留；此不是终态，后续 WAL-aware 精确副本核对才为实际证据。
