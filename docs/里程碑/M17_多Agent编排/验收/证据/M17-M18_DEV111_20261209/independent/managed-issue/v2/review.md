# DEV111 · 受管 Codex 登录目标的真实本地宿主发行顺序

## 基线和边界

- DEV110 原 382 path SHA全同后，独立快照捕获 13 个候选生产文件（candidate-source.json SHA 7e62e90e312d38829220d533396faf58bf5719f90f08cac7920da3e5b1091a56）；两个实际测试根使用完全相同候选。当前后续生产若变化须再核影响。
- 复用既有 codex-metering-regression.test.ts 的真实 BotWork/Plan/Attempt/Admission/Budget/M14 AgentStore/AgentRunService 和实际 file-based SQLite；唯一受控边界为已明确标识的合成原计划/受理、原生资格 proof 载体、测试资源观察和 recording driver。未真实启动 Codex/App/模型、无实际账号或供应商、无凭据文件/网络。不是实际 Native 资格或原整条 E/S。
- 原 leader 受控终态仅准备合法成员 Work；被验 child 的运行、准入、durable gate、dispatch、terminal和预算收尾均使用实际生产服务。验证 AgentRunService 实际回调顺序；host callback 按当前 AgentTaskService:1246–1250 的 await后 assertNativeCurrent 再调用原 beforeNativeIssue 结构，未另外声明完整 TaskService 驱动 U/E。

## 实际结果（14 独立合同：旧13绿＋新正向1绿）

| 合同 | 真实受控结果 |
|---|---|
| 绑定/资格正向 | 实际 bindCodexSubscriptionTarget 从 schema形合成观察生成唯一精确 binding；compatibility 与 input binding 同值，原受控最终 proof 正向。 |
| 正向顺序 | prepare-enter→prepare-return→即刻真实 host gate commit→真实 M14 SQL dispatch→记录driver start。前4观测均原 turn accepted、run/native null、budget reserved、issue Events0。BotAdmissionService.beforeNativeIssue commit 时仍 accepted、budget issued、原admission.runId已绑、issue Events1。记录driver start时真实原 turn dispatching、exact run、native null、同issued。随后一次受控 native started/terminal，真实原budget settled、admission released，唯一issue/唯一start。 |
| prepare await 账号变更／正常停止／当前authority撤回 | 3独立绿；原 accepted/run/native null；真实 durable gate 0次，预算保持原reserved，不重发；准备资源 discard1。 |
| host callback await 同三种失效 | 3独立绿；进入回调但在原真实durable gate前由当前同步复核拒，原accepted/native0、durable issue0、预算仍原reserved。 |
| host显式false | 返回 null；无实际durable gate或native issue；原accepted保留。 |
| 最终同步复核（已经真实durable intent后又失效） | 原accepted/run/native null，driver start0；已真实提交的原issued预算、admission.runId与1条issue授权保持事实。**不是证明原命令已发或应自动退款／重发**，该原意图应以独立准确回执核定。 |
| missing binding/mismatch compatibility/错误capability/缺最终authority | 每项新独立 fixture，均在 child run持久化或 carrier创建前拒，无native open。 |
| 最终authority明确false | 实际 provisional child run可创建，但 carrier native open0，Run failed且ended，原accepted保持，issue0。 |

旧根首轮 14 包含1个外围断言红：成功顺序与一次开始已满足，测试误将 success cleanup 的 discard 期待0。现生产 AgentRunService.dispatch:850 的 finally 明确正常也 discard，故保留旧实际红/其受控 unknown/issued 历史，未重新打开或重发。仅全新物理根同源改正这**唯一**断言为discard1并补记录，实际正向1/1通过（其余13 deliberately skipped，因为原已通过）；完整原terminal及真实收尾随后全绿。不可把旧失败篡改绿。

## 资源与原意图保留

两根各自测试worker 41194/42092，15个原物理 SQLite 文件的 closed SHA/dev/inode/size 与独立 immutable read-only 审计逐一相等；无 WAL/SHM/journal，quick_check ok、FK0、active run0、app_secrets0、实际 bot_native_profile_probes0。两个私有HOME/state 文件数0。所有受控 process IDs 是 test carrier，不冒真实 OS进程；旧受控 unknown、未发行原accepted与 reserved/issued admission均原样留证，不再操作。正向单独原工作已settled/released。

新测试类型检查通过。没有增加正式整例数量：实际账号/API、完整Native角色稳定性、实际物理读写ACL及M17各受管资格仍须独立证明。
