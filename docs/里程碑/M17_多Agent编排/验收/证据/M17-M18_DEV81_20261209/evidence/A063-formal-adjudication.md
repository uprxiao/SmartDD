# M17-A063 当前 DEV76 独立 I/S 联验与原四步裁决

冻结输入：DEV76-source manifest `ca8437f040382bda5d4cafbc678153bf1d22e991b9b02820d1f0907d276445f3`；352项前后逐 SHA 一致。实际命令使用 Electron 42.11.14 **仅 Node 模式**（Node 24.19.0/ABI146，真实 better-sqlite3），不进产品 main 或 GUI；真实包中原 native process identity helper SHA `5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080`，macOS arm64。全部新独立私有合成根、空 HOME/环境无凭据、无真实供应商、无网络、无用户真实资源。生产源码、公共账、Git均未修改。真实驱动五阶段全部 PASS，原全部实际外层句柄和两个惰性子进程正常退出，无信号 fallback。此报告仅输出协调者可核的 I/S 事实。

## 精确按原 A063（F0/F4、I/S）

| 原步骤 | 当前实际事实 | 对应原证 |
|---|---|---|
| 1. 持锁且有真实活动旧 Host，启动第二个候选 owner | 旧实际生产宿主服务 PID56156（真实 Darwin birth），真正持生产 lifetime gate 和实际受管 DB shared；原 Work/确认/Plan/正式Run（非draft）已真实接受，run running、原 lead Task/accepted Turn、原管理 admission claimed、预算reserved、原真实 prelaunch run preparing 且 native 未发行。真实自有惰性资源 PID56233 与老宿主同 kernel group，独立对照56153，真实 readonly SQLite peer56242。候选56257正常生产 ownership 请求。 | `evidence/old-ready.json`, `peer-before.json`, `run-result.json` 第1步。 |
| 2. 观察维护/执行身份拒绝、无重复派发/旧 orphan 自动 finalize | 候选实际被生产门拒「该数据目录已有运行中的 WillYou 宿主…」，没有打开业务 DB/启动恢复；同旧 owner/真实 group仍 live，peer两次原物理 inode/全部170 SQLite 表计数和规范SHA、关键原row逐字段相同，旧 preparing 仍原状态/原键、原 Work/Turn/admission/budget/epoch 无变化，0原新发行。DEV64 既有两个真实打包App owner/正常guard、旧55→56真实schema/维护门另外证；不把卫兵候选冒全面业务宿主。 | `candidate.json`, `peer-before.json`, `peer-after.json`, `run-result.json` 第2步；DEV64 已存真实 App。 |
| 3. 停止精确已授权旧 Host 并核实际组安全 | 原 old handles正常关闭，owned inert 56233、原受控计划 carrier 56219 都以 code0 结束；真实捕获/核原birth/旧group空、old PID56156 code0；已知未发行原 cap run由真 AgentStore 正常 stopped（旧无假 native PID），原 accepted Turn逐字段不变，admission/Work保留准备恢复。对照56153原组/出生仍 running 且未被操作。 | `old-before-close.json`, `old-closed.json`, `run-result.json` 第3步；DEV17原真正已受控旧 host/orphan 同原键物理恢复，DEV35/36a 原真实 native/子组排空另证。 |
| 4. 新宿主核恢复记录及手动继续 | 等原物理已安全停止，真 new owner PID56332 同DB inode436782875、同gate inode436782871，原epoch和老DB全部表只新增业务host epoch；真实 `BotWorkControl.recoverAtStartup()` unknown1/waiting1 原admission持有暂待核、Work awaiting-continue。此时原 continue 被 real runtime拒绝且DB全不变。仅经真实 `originalM14NeverIssued` 原证（同原turn，没有发行/开始）、真实当前 `M14ManagedTurnBudget` 结cancelled、真实当前 `NativeDocumentWorkRuntime.resources.drain` 在原活动全停核完整五安全条件、真实 runtime.reconcile 释放原资格；未明示 continue 仍不领。真实 local-user `BotWorkControl.decide` 重新核并记录同 Work/run 明示继续 5f785026-661b-4b72-b01f-3227231ca401，真正 `canWakeRearmedOriginal`、原 admission ID/序1/budget op 同键复用、原 Task/Turn/input/receipt 不变且 next actual issue=0，无额外 Work/task/turn/run/attempt。实际真实 native qualification=false（原正式 Work 缺唯一实际私有资料准入意图）；正向 eligibility 是 F4 测试前置，只保全这次受控本地原资格，不是真实供应商/ACL。 | `new-result.json`, `new-closed.json`, `run-result.json` 第4/5步；`independent-closed-audit.json` 原 ledger、所有旧原收据及最终完整性。 |

## 是否需实际发起下一原生回合

原 A063 明示 I/S，不是 E 或跨供应商功能；原步骤4为「新宿主核恢复记录及手动继续」，期望独占、旧安全才获权、未知不全局放行、独立对象不被停止。**没有要求在此重新发行下一真正 native turn**。本轮真实本地 user 决定、原安全 gate/ownership、host recovery、原 `continue` 及 `canWakeRearmedOriginal`/同键 admission 在受控F4已逐原证明，故无需为此用例另发真实模型或伪造权限。实际当前生产 `NativeDocumentWorkRuntime.control` 已明确 false，不能被记作真实 native 资格或真实下一 turn 运行；测试专用 `canContinue` 仅代入F4明确本地文档资格前置，M14预算/旧归属、真实物理排空、真实门、恢复、用户处置、原键重领均为原生产实现。实际 `decision-to-native pump` 有意不接线，未发送任何 native；旧 source-known turn 不冒「原未知效果」的可重发。旧 DEV36a 真未知结果/物理资源释放分离继续作为独立对应 S 证；现行 `drained`, `observeStoppedPreviousNativeOwner`, `release`, `recoverPreviousOwners`, `runtime.canContinue` 方法相关源码与该原证逐字相同，DEV17原 `recoverOrphanRuns` 方法同SHA，DEV64全守卫辅助源码同SHA。

**推荐协调者按原 I/S 合同整体闭合 A063**（当前 Mac F0/F4、实际已知未发行和已存实际未知对照），不改变任何原安全规则，不声称真实外部原生权限、新native调用、真实新产品App启动或其它平台已经通过。待最终构建若受影响另复验。当前末态受控domain Work running/admission claimed/reserved，原 M14 turn accepted，真实物理和队列均空；本测试根已关库、永不重开/发行，并非可复用 App seed。

## 独立关闭核验

`independent-closed-audit.json`：7个精确本轮 PID/出生状态 stopped；5个组空；三个准确 DB/owner/maintenance gate 文件 `lsof` exit1 无输出；无WAL/SHM/journal；本轮170表与最终真实 worker 逐SHA完全一致；SQLite integrity=ok、FK0；56 schema/2 origin epoch；原 clean 磁盘三文件核前后哈希/inode均不变。原安全0已发行、原新任务/尝试0、`ai_tools/ai_providers/app_secrets/native_profile_probes=0`，唯一profile是无 executable、空 env/args 的合成引用，HOME空。原 Work和Turn依原同identity保留。`source-continuity-adjudication.json` 提供旧DEV17/DEV64/DEV35/DEV36a实际原证和当前未变函数精确SHA。`all-original-reds.json` 提供4个旧独立失败根的相对文件和SHA、原因、实际关闭，不重开，不重发；最终闭库只读核验曾将原profile空数组误认为对象，按实际既有schema修正检查（数据未改）。
