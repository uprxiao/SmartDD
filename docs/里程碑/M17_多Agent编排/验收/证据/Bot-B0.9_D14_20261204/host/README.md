# D14 Host、回执与资源恢复实验（开发前）
- 目标：D13 §6 「真实 Host A/B 与交付」「多工作/资源恢复」「可感知异常」；编号 T-D13-02、06、07。
- 范围：当前仓库 M14 生产类的服务层/SQLite 集成、已有生产回归、研究候选协议。使用明确的虚拟 driver；不调用外部模型、不访问日常数据、不启动正式 App。D13 已保存真实模型回合；本实验不能替代正式 Bot 权限/交付接线。
- 环境：`/tmp/d14-host` 独立 HOME、TMPDIR、缓存；真实 Electron Node 下 better-sqlite3、全量实际 bundled migrations、真实 AgentStore/RunService/TaskService/DelegationService/GitWorkspaces/DirectoryQueue；另用两个 Python OS 子进程竞争同一 SQLite 库候选表。临时业务文件和 DB 自动清除；保留脚本、日志、原键/资源事实、源哈希。无生产文件修改。
- 复现：将 `final/{host.test.ts,operation.py,command.sh,vitest.config.mjs}` 放入 `/tmp/d14-host`，该处将 node_modules 指向本仓库，再执行 command.sh。回归独立执行 regression/command.sh。环境固定源码版本参考 base-commit 和 source-sha256。

## 新增可重复集成实验：3/3
1. 候选 A/B 类型化评审：沿用 D12 的实际 M14 delegation + fixture driver，四个真实 attempt/turn/native/binding/notification receipt；A 与 B 同 profile、异会话，返工后各自沿用会话。失败反馈要求返工，完成或 PASS 文本不等于审批；仅 B 对当前 frozen digest、当前 attempt 的显式 PASS 放行原 A。错误 task/native/attempt/actor/digest、V1 过期 PASS、同键异意图均拒。候选 ledger 对 FAIL、PASS 各注入事务 commit 前失效和 commit 后丢响应，前者 rollback，后者重新打开从原键取回固定结果而非重新写，最终只保留两条 verdict，一条当前批准。该 verdict 账仍独立于实际 M14 host；正式跨服务业务事务未接线。
2. 全新多 Work 与受理协议：W1/W2 是两不同真实父任务，分别以相同外部 requestKey（由 parent scope 约束）产生不同真实 delegation/child。两个真实 OS PID 同时执行候选 SQLite BEGIN IMMEDIATE 预留同意图，只一方取得 dispatch=true；M14 调用一次后不收响应，候选靠 parent+原键从实际记录取得 child/attempt/turn receipt；比较实际 title/instructions/model 与冻结意图；错称 receipt/同键异意图拒绝。真实进程在写 receipt 后 commit 前强制退出（86），SQLite 回滚至 PENDING；再进程提交后立即退出（87），新进程原键读回完整 receipt；实际 M14 同键重复返回原 delegation，实际 DB 2 delegation/2 attempt。无 receipt 时明确 WAITING_RECONCILIATION/HOST_ACCEPTANCE_UNKNOWN，而非推断未接受、重复提交。控制状态撤权/停止/旧 version 阻断新派发，迟到已受理 receipt 记 RETIRED，历史旧 ACCEPTED 在停止/升版后 effective:false。
   - 两真实 M14 委派写入同一目录：实际 FIFO A active/B queued→A released/B active→二者 released，不完整 drain proof 拒绝释放。第三个同根普通 M14 任务同时运行、不被代入委派 FIFO，后续保持原 native ID。这里验证的是现有 M14 语义，不是全局工作区已与普通任务或 PTY 互斥。
3. 新服务重开：实际 M14 mode disable + cancel 队列子任务；同一 disk SQLite 关闭后创建新 AgentStore/RunService/TaskService/DelegationService，取消状态不丢，普通父任务继续同 native；原 requestKey 返回原 canceled delegation/child，新键拒绝「未开启」，实际仅一 attempt。另测已被 M14 接受而内容与预留意图不同的 receipt，被候选 HOST_INTENT_MISMATCH 阻断。真实 App 进程重开未做，这里属于服务重开。

## 红绿与生产回归
- baseline 2/2；有意添加「已停止/升版后历史 ACCEPTED receipt 不可被继续当作有效」断言，原候选缺 effective 字段失败，1/2。保留 red-effective 全部输入及失败日志。修复候选重复回执与当前生效状态分离，新增 Host 重开/意图核对和 typed verdict 故障断言后 3/3。
- 真实生产 6 个测试文件 220 passed、1 conditional skip（221），与 D12 原有回归为同一案例，不叠加为新的正式验收计数；覆盖普通委派与原 native、旧节点恢复、停机/撤回资源、精确 Git provenance、不同父任务并行 Git worktree、持久目录 FIFO。随后单独启用 M14_REVIEW_WALL_CLOCK=1，原跳过的 P3 企业审批等待真实时间用例通过（62,123 ms，断言等待期间副作用0、释放后恰好1，取得>59 秒执行预算）；long 其余44项按选择性执行被跳过、与前次重复不增加统计。合并生产唯一用例 221/221；不是 D14 新增功能验收。

## 研究结论 / 尚未成立的保证
- 可复用生产 M14 durable receipt/真实任务归属、目录资源、原键重复、取消与 native 恢复。新 Bot 协议需把业务 operation/intent digest/transition 与真实 M14 受理权威边界联合处理；因候选 prepare、真实 M14 delegate 是两个独立调用，本实验只证明可回查已接受，不证明跨调用原子发放授权，也没有通过候选来取消已经被生产受理的任务。生产接线必须在实际受理事务重验当前 work、actor、ACL、版本、目标 model/profile/revision、workspace/资源以及 scope，并有 fencing/区分已受理与执行，严禁把旧 receipt 视为授权。未知接受默认暂停，只有权威可证明没有接受且仍具授权的明确恢复才可能重试。不要用无约束的后台再次派发。
- 候选当前 Work 采用一 Work 对一父 task，仅验证最小桥接。真实多 Bot 任务映射和正式 A/B 权限、最终产物不可变存储/签名、审批原子边界、停止/用户撤权后正在运行的模型/文件/命令权限回收、同 root 普通任务/PTY 协作规则、历史访问、真实 App/宿主系统进程重启仍须正式实现后验收。尤其生产普通任务目前可以同根并行；如果本期要求 Bot Work 与普通任务/终端全局串行，应定义谁受约束、资源冲突提示与恢复，不改写既有 M14 的语义。
- 可感知异常建议映射候选 reason：SAME_KEY_DIFFERENT_INTENT → 已有请求内容变化，请重新确认；HOST_INTENT_MISMATCH / WRONG_RECEIPT → 回执与任务不一致，停止交付；HOST_ACCEPTANCE_UNKNOWN → 待核对原请求，不自动重发；STOPPED/REVOKED → 工作停止/权限撤回；STALE_VERSION → 计划/配置已变化，需重新预检。这里只证机器原因与恢复状态，无正式 UI。
