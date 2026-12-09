# DEV35→DEV36 独立 B：原请求恢复、UNKNOWN、父预算、原结果的补验

只在各自私有临时根运行，DEV35 与 DEV36 正式冻结各 339 项输入前后逐项 SHA 相同；二者生产差异仅 attempt-service.ts + plan-service.test.ts。未修改共享源码、测试、Git 或正式结果账；无账户、真实供应商、外网、实际 UI 或原生系统进程，亦未访问协调者正在工作的 DEV33a 现场。受控 driver/profile 证明与启动、调度和观察故障门均明确属于测试夹具，真实宿主、SQLite、文件及原物理 DB 只读观测属于 U/I。

## 实际运行

| 版/组 | 通过 | 失败 | 过滤/跳过 | 退出 |
|---|---:|---:|---:|---:|
| DEV35 initial | 1 | 2 | 0 | 1 |
| DEV35 corrected-observation | 0 | 2 | 1 | 1 |
| DEV35 remaining | 2 | 1 | 2 | 1 |
| DEV36 replay | 2 | 0 | 3 | 0 |
| DEV36 post-close | 1 | 0 | 0 | 0 |
| DEV36 affected-recheck | 5 | 0 | 75 | 0 |

DEV36 共 8 项实跑全绿（其中 5 个原用例相关局部、A105 独立 post-close、协调者冻结的 linked unknown/late acceptance 两测试）；过滤项非通过。旧 5 次失败均保留，归因区分产品红、夹具错误/调度门和实际正确拒绝。

## 已证产品红及同断言复验

DEV35 实际已关联独立 reviewer 的原 M14 turn 终态 UNKNOWN，原准入/预算同属 UNKNOWN。只查原 dispatch receipt（实际 HostTools），却使 attempt unknown→dispatched、gate BLOCKED→WAITING、原 receipt 计数 2→3；M14 状态仍 unknown、原受控调用4→4、专业审计0。原第一次错把 read DTO 当 dispatch effect DTO 的失败留存；第二次改正 DTO 断言后以同业务 expected unknown 确认产品红。两份原物理 DB 正常关闭，独立 immutable 摘录和 SHA 保存且未改。

DEV36 原修正断言文件逐字节不变，仅在新物理根复验：unknown→unknown，gate BLOCKED，原 receipt 1→1，M14/admission/budget unknown，调用4→4，0 review，重复原键返回同 view。原未知已关联原 Task/delegation/attempt/Run/turn，不是尚未关联的 late acceptance。冻结源码两新原测试（已关联终态unknown不可发行/未关联迟到受理只关联一次）独立5项分组中实际绿。

## 原正式用例结论

| ID | 本轮新增实证 | 保留缺项/整例 |
|---|---|---|
| A032 | 当前真实独立 reviewer，实际确定性封存文档核对；无发现/负证的 FAIL 拒，0 review；原 unknown 回执查询真实产品红已按同断言复验 | 真模型有效独立专业 FAIL/真实原生传输 unknown 未核；部分 |
| A036 | 两受控实际 pre-open TIMEOUT/EXITED；实际原 M14 未发行终态、准入/预算原收据；精确 safeTransientRetry 当前材料，同 child/delegation 一次新 attempt、第三拒；0 child native turns，0 专业 FAIL | 受控负责人调用不等实际自主模型；真实供应商/物理原生收尾未核；部分 |
| A067 | 同已正式受理 Work 两独立真实 M14 原 Task/Turn，同父 last managed-turn 争用；真实事务在途2 used+1 reserved，另一 queued、无 budget/Run；原 unknown 保留3 used、金额/token null，旧 CAS/重复 wake 不增加 | 无真实provider 费用/用量或真正并行原生；同进程原子事务；部分 |
| A105 | 同真实 child 两尝试/两原件不同 SHA；V1/2 实际 Host observation 2→1、2原机械消费/2真实宿主通知，实际99页精确重组、V2物理文件暂移失证但保留历史消费、恢复；独立新只读 worker 同物理原DB再核当前 retention/consumer和两正常错revision拒，SHA不变 | 无真实模型专业消费/真实 E 与完整 View；原单调用多逻辑映射旧证不重复；部分 |
| A106 | 实际 accepted Work A 原 child unknown，依赖不创建，新任务不重发；另项目 Work B 真服务/实际封存文本核对/原负责人交付收口 delivered；双 Work/原 key 分离 | 没有真实供应商/原生工具、真实App E或用户处置；部分 |

**原正式用例新增整条通过 0**，本组补5条软件局部证据、修正1项实际软件红；不把8项软件绿计入187正式用例完成数。所有原合同逐步骤、旧证明确 SHA、実际数值及剩余参见 coverage-dev35-dev36-recovery-b.json。

## 资源与证据

- 13份专属合成物理 SQLite fixture 全部关闭；无 WAL/SHM，完整性/FK 检查全绿；每次只读核对前后 SHA 一致，原 unknown 状态作为历史数据保留。所有专属 runner 原句柄退出，实际已记录的独立 worker PID 最终 existence-only 核对均 ESRCH；未产生真实 native/App/provider 子进程。临时物理原件只保留作证，不向公共源码复制。
- DEV35 旧根：`/private/tmp/willyou-dev35-recovery-b-mwKvcx`
- DEV36 新根：`/private/tmp/willyou-dev35-recovery-b-dev36-lcC27j`
- 源、结果、原物理引用均见 evidence-whitelist.json 的相对路径/大小/SHA；物理DB/大raw只私有保留，不列入可归档公共证据白名单。
