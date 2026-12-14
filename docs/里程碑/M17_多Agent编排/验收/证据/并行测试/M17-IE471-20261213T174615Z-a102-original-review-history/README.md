# A102 历史失败和当前版评审门

R471 实包从独立副本冷开，实际查看同一原工作的唯一交付回执、当前 V2 的评审门和原审核任务。V2 原件无法重新核定时，当前版仍显示受阻，不显示免审或沿用 V1 判决。随后用真实键盘选择原尝试，点击对应原复核记录，核实展开后原 V1 失败、目标版本、复核成员以及不得用于当前放行的提示。

首轮正确选中旧尝试，驱动在折叠状态用可见正文找收据号，因正文未展开而超时。用折叠和展开两种原结构验证后，在新的隔离数据副本实跑。展开后才核可见正文，正常退出，两次审核及原交付条目保持一致。本次证据为签包对历史受控业务的真实投影，尚待同正式实包业务里的假分类尝试、原复审、独立 QA 和交付。

[历史原件截图](a102-historical-review/attempt-001/04-original-v1-fail-history.png) · [原判据与实际回执](a102-historical-review/attempt-001/actual-history-and-current-boundary.json) · [校验清单](a102-historical-review/attempt-001/manifest.json)

R475 独立功能 Work 的真实 Codex 双资格和界面需求确认已通过。原负责人首份候选被结构校验拒绝，随后同原回合的第二份候选通过结构。真实启动预检显示独立复核报告节点缺可执行确定性核对，拒绝受理，未创建正式 WorkRun。原 App 正常退出，已核闭库完整性并保留原拒绝回执、原物理库及校验副本。 [真实功能确认与预检拒绝](a102-real-feature-relabel/attempt-001/r475-real-feature-plan-and-preflight-rejected.json)

规划上下文已给出原复核模板的段落键，并明确同节点报告的可执行校验与独立专业判决分别需要证据。类型检查及原合同选择器的定向回归通过。此次源码改动晚于 R475 实包。 [规划提示定向复验](a102-real-feature-relabel/attempt-002/a102-review-plan-guidance-targeted-regression.json)

同一原负责人从已确认 Work 的真实群回复生成 V3，补齐代码复核报告的验证。早期接续驱动把原 V2 仍有效当成前置，实际产品已正确标为被替代，保留驱动失败后沿现行 V3 续接。真实第二次预检引用第一份拒绝，随后明确拒绝覆盖报告缺验。冻结生产函数离线复现此拒绝，验证修正五节点结构及两独立软件配方。R476 的规划提示已完成签包与原生校验，本轮原 Work 延续同一 R475 包。 [V3、第二次拒绝与完整生产合同对照](a102-real-feature-relabel/attempt-003/r475-actual-v3-second-preflight-and-coverage-contract.json)

原负责人同一 Task 提交 V4。在实包通过第三次预检并正式受理一个原 WorkRun，保留前两份拒绝和新收据的逐次关联。虽然受理后外驱动按错误历史索引停止，独立只读核到两条软件验证批准、宿主正式受理和首负责人真实原生回合完成释放，原 Work 继续执行。 [实际受理与首原生回合](a102-real-feature-relabel/attempt-004/r475-a102-original-v4-real-acceptance-and-first-native-lead.json)

同一正式 Work 的原作者提交实际 Git 第一版，确认仅改指定文件，可信验证脚本与原 Git 字节相同。两条标准用例均有原始执行摘要和退出码。原产品独立覆盖通过。首版仍含可由实际独审检查的重复条件，独审任务已实际发行，正式 QA 尚未发行。 [原 Git 首版与真实自测](a102-real-feature-relabel/attempt-005/r475-a102-original-author-v1-real-git-and-verifier.json)

指定评审者对实际 V1 的技术与业务两个维度均作 FAIL，原报告字节、原 Git 与回合排空已核。同一个 Work 经真实界面提交普通 Bug 重标，先只暂停该 Work，后明确确认并真实继续。原确认和原独审历史保留，同一 Run 进入 V5，正式 QA 仍零次。后续核新版实际原作者与同一评审者的复审、QA、交付及扩范围对照。 [实际首版失败、重标、确认与继续](a102-real-feature-relabel/attempt-006/r475-a102-real-review-fail-relabel-confirm-and-continue.json)

R475 原负责人在同一 Run 封存计划第 5 版，宿主标记五个节点都受新确认影响。原首次尝试已收尾，宿主仍因原失败策略为阻塞，拒绝原节点进入新版，两个实际工具回执均明确尚未发行；正式 QA 保持零次。已复现并修正重新执行门，将纯改类时对原验证配方的复用限制为真实用户确认、原受理、原材料和等价计划。12 项定向回归通过，含变更正文、配方、写入范围后的拒绝。R477 测试包签名及六项原生检查已核。R475 正常退出在观察期内未完成，原现场仍保留。 [真实拒绝、定向复验和新包](a102-real-feature-relabel/attempt-007/r475-relabel-continuation-refused-and-r477-targeted-regression.json)

R475 正常退出收尾时，最后只余原隔离测试驱动所持的主调试连接。核实原生会话已退出、旧 App 无实际数据库句柄后，释放该驱动。旧 App 和两处端口均已停止。闭库和备份完整性检查通过。R477 冷开已绑定同一物理隔离库和真实页面。三组受影响回归 246 项通过，11 项按配置跳过。 [隔离收尾、实包冷开与回归](a102-real-feature-relabel/attempt-008/r475-normal-shutdown-and-r477-actual-cold-open.json)

R477 原订阅读写资格均已实际验证。首次接续驱动仍要求重开前的运行版本，保存该驱动失败并正常退出。修正重启状态判据后，真实界面继续同一 Work。原负责人首次只读核收据，本轮用真实群回复明确触发原节点安全申请，宿主已实际登记原用例设计人第 2 次尝试、原交接与委派。原 V1 的两项失败仍保留，正式 QA 仍零次。 [实包继续与实际新版尝试](a102-real-feature-relabel/attempt-009/r477-explicit-ui-continue-and-actual-revised-attempt.json)

原用例设计人第 2 次尝试通过实际原生回合完成，仍是原成员和原委派。原作者第 2 次尝试在原生回合发行前明确失败。两包 Node 可执行的 SHA-256 完全相同，原批准只绑定旧包路径，新进程只接受当前包的固定位置。本轮保留原失败，换为从首次受理到返工都使用同一签包路径的独立真实对照。 [真实新版用例及作者环境拒绝](a102-real-feature-relabel/attempt-010/r477-revised-real-cases-complete-and-writer-fixed-runtime-path-refusal.json)

原隔离 Work 经真实界面暂停，现场仍有两条从未启动的内部通知，底层无在途回合或原生进程。退出保护仍将负责人列为工作中，保留原隔离实例和数据。新对照为独立测试库和 Git 项目，使用同一签包路径开始完整验收。B027 已准备沿真实软件回执核四页签，实际 QA 与界面结果仍待。 [原暂停及同路径签包对照](a102-real-feature-relabel/attempt-011/r477-original-parked-and-stable-package-control-started.json)

R477 同路径新对照在真实界面确认需求，原负责人自然提交的两版计划校验拒绝被保留，第三版真实预检通过并唯一受理。作者自测与独立 QA 的批准均指向当前签包内的同一个 Node 运行器。原首版用例节点已进入真实业务。 [同路径实际受理与运行器范围](a102-real-feature-relabel/attempt-012/r477-stable-path-original-acceptance-with-exact-runtime-grants.json)

旧隔离样本补做了真实扩范围负例。在当前普通 Bug 标签下，通过实包页面新增对外字段与调用方变更的 AC3。宿主留下待本人确认的新需求，原确认、原运行范围、既有派发数均保持，正式 QA 仍零次。另一个同签包样本继续跑首版独立评审。 [扩范围真实提案与零新增派发](a102-real-feature-relabel/attempt-013/r477-actual-expanded-scope-pending-approval-no-new-qa.json)

同路径新样本已真实完成首版 Git 实现、自测和原独审双维失败。首次界面驱动等待评审超时，继续读取原回执。提交改类时曾遇到负责人通知开始，首次未发行；随后实际提交一次，并等同一原通知排空。其后两次导航错误均在确认前，复用已保存提案后实际确认一次并继续一次。进入下一轮原计划与原作者接续，尚无正式 QA。 [同路径首版失败及真实改类](a102-real-feature-relabel/attempt-014/r477-same-path-original-software-pass-independent-fail-confirm-relabel.json)

同路径新样本第 2 次准备保留原作者、任务和委派，实际原生回合已开始并收尾。作者以旧实现版本申请新自测，宿主明确拒绝，未产生新版提交或正式 QA。真实失败指向当前交接的投影问题：旧候选仍显示为本次当前产物。已有回归先重现旧引用，再验证只显示本次尝试提交的准确版本。另补已确认变更后原负责人所需的计划对齐信息，三项定向回归通过。 [原测试拒绝和上下文回归](a102-real-feature-relabel/attempt-015/r477-active-same-writer-rejected-stale-implementation-and-context-regression.json)

同路径 R477 样本已正常退出，两个调试端口关闭，原 SQLite 完整性已核。R478 更新交接上下文，复用逐字核验的原界面输出，严格签名和六项原生检查通过。下一组继续原 ON 软件工作对照。 [R477 收尾与 R478 签包](a102-real-feature-relabel/attempt-016/r477-stable-sample-closed-and-r478-package-verified.json)

闭库复核 R468 A100 原正式业务，可复用 A102 的普通标签缺证负例。真实作者提交和自测后，同一候选在事件 98 仍因变更事实缺证阻塞；证据齐备后在事件 132 才登记 OFF 的独审不适用，事件 138 才发行原独立 QA。原 QA 真实完成，负责人交付。原闭库哈希前后一致。 [真实普通标签缺证的原历史](a102-real-feature-relabel/attempt-017/r468-a100-real-missing-facts-negative-for-a102.json)

R482 续验入口离线预检和 4 项重标及原评审身份回归通过。启动校验拒绝了旧包、迁移驱动和不匹配目标。保留 ABI 不匹配时未进入业务测试的首次回执。新隔离实包尚待执行，原同一 Work 的实际 V2、复审、QA 与交付仍缺。 [R482 定向回归与预检](a102-real-feature-relabel/attempt-018/result.json)

R483 签包的 A102 独立载体已复核。原 Git 基线和两项配方未改，当前包、上一包拒绝、项目隔离与页面动作坐标约束已核。只读等待改为直接校验原包启动进程和物理库身份，真正界面动作仍独立核对原渲染目标。原关闭历史通过 immutable 核对，未启动 App 或模型。 [R483 接续预检](a102-real-feature-relabel/attempt-019/r483-a102-signed-package-and-cold-driver.json)

A102 接续载体已重新绑定当前 R484，拒绝旧 R483 路径、签包和异目标。保持同一原 Git 样本与现行验收判据，独立读取的阶段时限按已实测的有效业务进度调整。本轮为离线复核。 [R484 接续签包及原样本](a102-real-feature-relabel/attempt-020/r484-rebound-original-isolated-fixture.json)

R484 已在新隔离实包核实际原生读写资格，并经真实界面确认原功能需求。现提交、包冻结源码和完整既有回归的五份关联源码逐字节一致，可复用关联十四项绿色结果。继续原负责人规划和实际首版评审。 [实包前置及当前回归](a102-real-feature-relabel/attempt-021/r484-actual-native-qualification-feature-confirmation-and-current-regressions.json)

R484 负责人原第二版计划经宿主验证。旧测试驱动把原用例的有效传递依赖误判为缺少直接边，导致预检前退出。独立物理副本可完整读取原已确认需求和原已校计划，零正式 Run。用原失败计划确认调整仅接受真实可达依赖，缺用例／评审、环和未知引用仍拒。原 App 正常退出，冷恢复同一物理库、同一确认和计划，真实预检与正式启动只建立一个 Run，两份真实软件批准身份和运行器均已核。 [原计划驱动修复与实际受理](a102-real-feature-relabel/attempt-022/r484-original-approved-transitive-plan-driver-fix-and-actual-acceptance.json)

R484 原 QA 的 AC1/AC2 实际用例原件已按字节、冻结内容与正确原生来源校验。独立产品成员对相同原件完成业务覆盖和验收预期两维正式通过，并安全收尾。正式 QA 零派发，原作者接续首版。 [实际用例及两维覆盖](a102-real-feature-relabel/attempt-023/r484-actual-original-cases-and-independent-coverage-drain.json)
