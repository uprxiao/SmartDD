# IES392 后票原生排空复核

IES392 后票真实候选 `2f45eff5…` 与同版 AC2 PASS 保留。观察器在 00:24:51Z 到自己的观察上限时，实际后票尚为 `started`。随后协调者核得该轮 Agent turn 在 00:24:58Z `completed`，00:25:04Z 有 `turn.settled`。后票的正式 attempt 仍 `active`，准入仍 `claimed`。原独立写者根 PID 9168 的 `armed/attached` 有原记录，欠同一 worker 的 `closed`。原写者 PID 与已绑定进程组后来确切停止，根已消失时原树查询为 unknown。当前只读复核不连接 App 49332，也不重发或清收。

[当前后票提交和测试 I396](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-I396-20261213T002445Z-ordered-candidate-checkpoint-0ffssikx/README.md) · [原观察停止](/private/tmp/willyou-ordered-author-followup.0ffssikx/evidence/same-live-observation-resume/observation-stopped-second.json)

## 现行生产时序

1. 正常正式写者先按 `native-git-registration.ts:444–477` 保存同 Work/attempt/Task/Run/binding/generation/permit 的 `armed`，实际 root 的出生身份经确认后入 `attached`，随后真原生回合才发行。代码和配方的软件效果与后续这个独立执行器的排空分属不同事实。已完成的候选/AC2 不受这次未证排空覆盖。
2. A77 `codex-app-server.ts:940–942` 在同一原生线程和回合接到 `turn/completed` 时调用 `releaseWriterExecutor()`。鼠标、调试连接断开和私有观察器预算并非业务关闭信号。写者桥也可能从同一 WebSocket 的 close/error、原 worker stdout EOF/error 或协议/转发故障触发幂等 revoke。桥停止接收新作用、只把未观察到结果的在途作用标 unknown，再调用自己的实际 worker revoke。外部现在无法区分本轮是哪条分支先触发。
3. `mac-codex-author-worker.ts:117–140` 的 revoke 会清定期轮询，立即调用一次 `ownedTree`，然后 `stdin.end()`。若当下原根已退、树变动或 helper 不可读，`observed=false` 直接 `finishDrain(false)`。最终只有原 ChildProcess 在 3 秒内以 `code=0/signal=null` 退出，累积已观察后代均确切 stopped、原已绑定 PGID 在另一个 3 秒窗口确切 stopped，才能由原 custody 写 `closed`。非零/信号退出、原句柄超时、后代或组未证停止、最终写入在提交前抛错，都会缺闭合事件。错误目前折叠为 `false`，未存安全的原因枚举或触发来源。driver `releaseWriterExecutor` 会放下原 lease，异步等待不产生 `closed` 的替代证据；普通再次 close 不会自动新建该原 worker 收尾结果。
4. 缺原 `closed` 已能解释眼前的卡点。`managed-work-boundary.ts:15–26` 认为原 custody 仍未收口，`AgentRunService.nativeBusy` 也将它计为忙。`delegation-service.ts:827–845` 因此不会进入原 M14 运行的正常自动关闭及后继回执，服务有 1 秒重检查，不能通过等待下一次定时器解除持久条件。`native-document-work.ts:642–647` 在 `drained()` 最前面拒绝。`work-runtime.ts:435–464` 只能保留原占用，正式 attempt 的 terminal 还要求同一 original admission 已释放。`turn.settled` 由 `agent-task-service.ts:376–388` 在实际 `finishDiff()` 的 finally 发出，代表原差异收尾回调结束，**没有** writer lease 的结论。后续独审、集成或交付等待该真源。

## 可区分分支的最小诊断

- 在原精确 worker ID 和绑定上记录安全、短小、一次性的 revoke 触发源及顺序。区分同一 `turn/completed` 驱动关停、桥端关闭或 EOF、协议/转发错误。只记录类别和时序，保留原操作 ID 与申请退出前最后一次确定活动，不记录命令原文、环境或账号。
- 在有实际原 ChildProcess 句柄时记录 root 出生身份、撤权前 `ownedTree` 成败、已核后代数量和最后一次完整采样，以及原退出 `code/signal`、超时或 child error、最后 root/已采集后代/绑定 PGID 的状态。`native/applications/process-identity.cc:184–234` 有意在根消失、进程身份或父子关系变化时报告 `unknown`，且追踪可跨进程组的后代。根和 PGID 晚时同时 stopped 因而不足作任何一条原失败分支的证明。资料目前不能判断 revoke 根先退、瞬时采样失败、异常退出、后代/组未证、超时或持久化失败哪项实际触发。
- 把原失败原因分为 `tree-unverified`、`exit-unverified`、`descendants-or-group-unverified`、`close-record-uncommitted`，绑定原 ID、原撤权阶段和观测摘要。失败事件保持 `unknown` 或原状态，不改变 `armed`/`attached`/`closed` 账。成功闭合仍在同一事务持久，现有 `run.native_git_worker_closed` 会唤醒 Work 复算，现有 Delegation 自动后续可继续。

## 最小安全修复及当前能做的事

- **先取得强证再改关闭。** 在写者桥禁止新 `process/start` 和其他副作用以后，等原已发动作安全到达原终态，或由同一原 worker 建立可证明的停止接收栅栏。在确认根出生身份仍活着时取得一份该栅栏后的完整树快照，再关原 stdin。若采样只是瞬间不完整，可在原根仍准确存活且已冻结新动作的短窗口内限次复核。原 root 在任何完整终末快照前消失、原动作未知、跨组后代未停、ChildProcess 退出或归属不可核，均保留不闭合。不能把之前某次轮询的残片或单次空 PGID 替换终末树。必要时在补受控 worker 协议时增加带原 ID 的关闭确认，仅验证栅栏事实，不把打印文本当物理终态。
- **先留红再做最小绿。** 独立 API 模拟原 `ownedTree=null` 与已退出、瞬时不全后原生存活有完整最终观测、已知跨组后代未退、原句柄超时/非零、重复 revoke、事务失败。只有完整正向的同原 `closed` 进入同一 receipt，负向均无 `member-admission-released`、无新 writer 和无新的依赖派发。必要的真实 S 使用批准隔离项目、已登记父根和一个可观察后代，保留所有原字段。当前没有运行这类新流程。
- **当前现场的正常产品边界。** 可继续查看既有候选、独立测试、真实 turn 和准入状态。普通「继续」和暂停无法补旧 custody，「取消」至多提交待排空的真实请求，缺原证明不能收口。`work-runtime.ts:420–442` 冷开只按已有原证复算；`native-document-work.ts:681–690` 的上次 Host 未知私有排空明确排除写者。原「补交缺失成果」也要求同原 worker 排空，且这里已正式提交过候选。现包未发现给已经附着的 writer 补测 `closed` 的正常入口。若今后协调者有授权执行原 App 的正常退出，物理清场与业务释放仍分别记账；现在保持 App、原数据和在途记录不变。不根据事后根/进程组状态追写原回执、重发或强杀。

[原 worker 撤权逻辑](/private/tmp/willyou-preparation-candidate-build.uwwo3quq/source/src/main/core/bots/mac-codex-author-worker.ts:117) · [原进程树查询](/private/tmp/willyou-preparation-candidate-build.uwwo3quq/source/native/applications/process-identity.cc:184) · [M14 工作循环的实际排空](/private/tmp/willyou-preparation-candidate-build.uwwo3quq/source/src/main/core/agent/delegation-service.ts:827) · [宿主正式释放条件](/private/tmp/willyou-preparation-candidate-build.uwwo3quq/source/src/main/core/bots/native-document-work.ts:642)
