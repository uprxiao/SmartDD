# A101、B077 冷复制资源归属前置

A084 的实包启动复现了冷复制只含 SQLite 和 Bot 内容时的启动中断。产品数据库内有原资源库标识，独立副本需保留同源标识和有效持久资源。补齐后 A084 在实际 R471 正常打开原草稿，提供了启动正向对照。复用同一检查给 A101、B077 的夜间接续。

关闭回执、原数据库身份与 SHA 检查均保留。新调度在收到原隔离实例正常退出后，先用已封存的同一驱动准备冷副本，再复制同归属资源库持久文件并复核字节。锁由新包正常建立。离线对照验证 307 个持久文件及错误原件、同目录、已有副本三种停止情形。旧调度尚未启动实包时已经退出，原生退出观察和 A101 独立取证进程持续工作。

初次前置检查结束时，A101 和 B077 仍等待原实例正常退出。

[冷复制校验](closed-database-capability-store/attempt-001/continuation-preflight.json) · [校验清单](closed-database-capability-store/attempt-001/manifest.json)

原实例正常退出后，R471 使用已核对的数据库和同源资源副本启动。原 OFF 历史和原作者未发行失败均可读。用户此前取消的旧副本工作仍待收尾，现已复现产品缺陷并通过取消定向回归。修复包的冷启动收尾仍待验证。

在独立项目目录中，新 ON 工作已通过实际读写角色资格检查和需求确认，真实计划已受理并启动独立 QA 原版复现。原 ON 的失败回合没有重发。A101 和 B077 继续按原用例验收，当前保持部分。 [继续执行回执](closed-database-capability-store/attempt-002/cold-copy-and-new-on.json) · [证据哈希](closed-database-capability-store/attempt-002/manifest.json)

新 ON 的独立 QA 原版报告按同一冻结 Git 树逐项读回，两条用例均达到原版复现预期。实际研发修复回合已启动。R472 的主进程源码已重新构建，签名、原生检查及三个文件的关联回归通过，实际取消回执另存。 [原版报告与修复包依据](closed-database-capability-store/attempt-003/repair-build-and-on-qa.json)

单独的 R472 冷副本通过实际取消复验。真实界面点一次取消，原 Work 进入已取消且只有一条宿主收尾回执。原作者失败及旧 OFF 交付保留，两条未发行通知按原键结束，没有新模型请求或在途资源。隔离包正常退出，原数据库字节完整。早先三次驱动停止均已留存。 [真实取消及退出证据](closed-database-capability-store/attempt-004/actual-cancel-and-normal-exit.json) · [证据哈希](closed-database-capability-store/attempt-004/manifest.json)

同一新 ON 的首版作者已完成两项自测并释放准入。原观察窗口先于指定评审结束，接续只绑定原实例、原 Work 和原运行。M18 B027 渲染回归已通过，待同一真实工作交付后核四个页签。 [首版自测与接续](closed-database-capability-store/attempt-005/same-on-author-self-test-and-review-handoff.json)

独立产品已对原用例版本提交「业务覆盖」「验收预期」两维 PASS，并释放原资格。冻结指定评审的首版真实回合已经发行，正式 QA 尚未派发。 [覆盖和指定评审回执](closed-database-capability-store/attempt-006/actual-coverage-and-first-review-issuance.json)

指定独立评审的首版真实回合结束。技术／工程判定 FAIL，业务／规格判定 PASS，两个维度均有原证据。首版目标为原作者真实 Git V1，正式 QA 的尝试、准入和派发均为零。 [原判决与 QA 保持等待的回执](closed-database-capability-store/attempt-007/real-first-review-fail-qa-blocked.json)

同队通过真实界面保存未来 OFF 修订 R4，并在独立目录中确认其需求草稿。在途 ON 的冻结 R3、指定评审及原 QA 等待回执保持，旧已交付 OFF 保留 R2。新 OFF 已确认，正式受理仍待。 [实际保存与确认回执](closed-database-capability-store/attempt-008/future-off-real-save-and-new-draft-confirmation.json)

原负责人将直接独审失败误填为下游触发的上游返工，并把同一作者尝试当成下游。宿主按原校验拒绝，没有派发。随后从真实群界面只向同一 Work 的原负责人发送一次澄清，现已记录原收据与回合，需求修订保持原版本。 [原拒绝与真实群回复](closed-database-capability-store/attempt-009/direct-review-rework-original-rejection-and-scoped-reply.json)

同一负责人收到澄清后，宿主接受直接评审返工。第二次尝试保留原成员修订、原 M14 子任务和原委派，已经真实发行新回合。原 FAIL 仍保留，QA 未派发。 [原作者实际返工回执](closed-database-capability-store/attempt-010/original-author-v2-actually-issued.json)

R471 原作者已提交 Git V2，但 V1 覆盖报告失效后，宿主撤销了同一活跃作者执行 V2 封版自测的权限。原 V2 和失败回合已留证。修复允许原活跃作者收尾，也允许独立覆盖成员核当前版并留新回执，旧 PASS 保持历史。原基线红测与修复后的两段定向回归已核，R473 待实包复验。 [授权循环与红绿回归](closed-database-capability-store/attempt-011/current-rework-v2-self-test-and-coverage-cycle.json)

R473 已通过签名及六个原生组件校验，关联回归通过 307 项，另有 11 项跳过。空账号隔离实包启动与正常退出已核验。R471 保留 V2 失败和原库备份后已正常结束。R473 在原 A101 物理隔离库恢复既有 ON 工作为等待继续，原首版判决、继续决定和未发行通知保留。首个驱动在无界面输入的资格读取阶段因缺字段停止，已保留回执并沿同一实例接续。 [新包、回归和原工作冷恢复](closed-database-capability-store/attempt-012/r473-package-and-original-a101-cold-recovery.json)

R473 在原 A101 工作通过实际 Codex 读取和作者文件资格后，点击继续一次，界面报告「冻结原作者的文件资格已变化」。旧、新回执属于不同宿主，但订阅 Profile、运行指纹及执行器一致。原决策和两条未发行通知保持。R474 的续核修复保留原授权、要求当前实际双资格，并通过关联回归和签包校验，继续同一原 Work。 [实包拒绝与续核修复](closed-database-capability-store/attempt-013/r473-real-author-proof-rejection-r474-continuity.json)

R474 在原库通过真实读取和作者资格后，实际点击一次继续，原 A101 从等待继续 V4 进入运行 V5。原负责人第一条通知沿原准入真实发行。原冻结授权和首版独立 FAIL 保持，原通知仅发行一次。新一轮作者、自测、独审和 QA 按同一原 Work 继续。 [原工作恢复与原通知的首次发行](closed-database-capability-store/attempt-014/r474-original-a101-continue-and-original-notification.json)

R474 原 Work 的三条负责人回合已按原顺序实际完成。第二次作者返工是历史发行前配置拒绝，始终无模型回合。当前宿主明确拒绝再派新尝试，原结果及首版 FAIL 保留。另用同一 R474 实包在新隔离项目经过真实规则界面确认 ON 和指定审，确认独立工作并实际请求负责人规划。 [原通知收尾、原返工拒绝和独立实包接续](closed-database-capability-store/attempt-015/r474-original-lead-drain-and-independent-on-plan.json)

R474 独立 A101 的首份计划校验被拒后，原负责人在原生回合内生成通过检查的 V2。第一次预检时仍未释放原规划准入，完整拒绝保留。确认规划真实终态与排空后，通过原拒绝收据在界面重新预检并正式受理。规则冻结为 ON，原 QA 开始复现，正式版 QA 仍无尝试。 [独立实际受理与原 QA 复现](closed-database-capability-store/attempt-016/r474-independent-on-actual-plan-and-qa-baseline-start.json)

R474 独立 A101 的原 QA 在原 Git 树真实复现，原缺陷与不受影响的对照均符合原版预期。已按原摘要读回两份成果和运行报告，原复现回合安全释放，原作者的第一条写入回合已经真实启动。正式复测 QA 仍未发行。 [原版复现原件与原作者实际启动](closed-database-capability-store/attempt-017/r474-real-qa-baseline-and-first-author-issuance.json)

R474 独立 A101 的首版 Git `a44976ee` 已封存，实际差异仅含 `src/label.mjs`。两项原作者自测通过并按摘要读回。原作者回合、执行器和准入均已结束，独立产品已进入覆盖派发。当前正式 QA 仍零尝试。 [首版自测、资源释放及独立覆盖派发](closed-database-capability-store/attempt-018/r474-v1-actual-author-self-test-and-independent-impact-dispatch.json)

R474 独立 A101 的原产品成员基于首版实现和已封存用例取得业务覆盖、验收预期两维 PASS，已读回报告字节并核原生回合和准入释放。冻结指定独立评审已经进入首版派发，正式 QA 仍无尝试。 [首版真实覆盖与指定评审派发](closed-database-capability-store/attempt-019/r474-v1-actual-independent-coverage-and-review-dispatch.json)

R474 独立 A101 的指定原评审完成首版真实审核。原报告按摘要读回，技术／工程 FAIL、业务／规格 PASS，原评审回合和准入均已安全结束。宿主标记首版实现 FAIL，正式 QA 的尝试与准入均为零。 [首版两维真实判决与 QA 禁行](closed-database-capability-store/attempt-020/r474-v1-designated-review-fail-formal-qa-held.json)

R474 的独立 A101 负责人首次把同节点失败作为上游返工提交，宿主拒绝且未产生效果。群内一条校正后，同一成员在原任务和委派中获准第二次尝试。账号读取通过，但冷启动工具目录核验拒绝，模型回合未发行。宿主登记明确未发行并释放准入，正式 QA 仍零次。 [返工派发及未发行证据](closed-database-capability-store/attempt-021/r474-direct-rework-dispatched-native-catalog-rejected.json)

确认全部隔离原生输入和准入已排空后，R474 正常退回原物理库。原实例未收到终止信号，已核对闭库完整性和摘要，保留 A101 原件以复查工具目录。A057 接续独立签包。 [退出及闭库对账](closed-database-capability-store/attempt-022/r474-closed-for-a057-rotation.json)

R475 在原目录拒绝分支补充阶段与字段状态，保留全部原核验条件。未记录目录原文、工具定义或错误正文。类型检查及 Electron 运行时三文件 150 项通过。诊断包沿用原 renderer 和原生资源，签名及六项原生冒烟复验通过。实际受管 R474 目录差异仍待原线程复核。 [诊断改动与测试证据](closed-database-capability-store/attempt-023/r475-managed-catalog-diagnostic-regression.json)

独立诊断仅复制原测试作者的一个真实历史文件，在无凭据 HOME 用同名的惰性本机桥冷开。四次全量目录核对通过，清空前后原线程的执行环境均为空，原件物理身份和字节未变。诊断没有发行模型回合，现有结果不能重现真实生产桥的拒绝。 [原历史只读冷开对照](closed-database-capability-store/attempt-024/r474-original-author-rollout-isolated-catalogue-metadata.json)

附加质量与运行回归的首次运行选错 SQLite ABI。确认本地模块是 147 后换到匹配运行时，三文件 254 项通过、11 项按原配置跳过、零失败。该批是本机业务与 SQLite 回归。 [原环境失败和匹配运行时复验](closed-database-capability-store/attempt-025/implementation-and-quality-regression-matching-sqlite.json)
