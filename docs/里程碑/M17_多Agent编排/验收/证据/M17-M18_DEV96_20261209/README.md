# DEV96（2026-12-09） B001 原三个入口整例通过，A001 两真实普通子任务与原通知缺项

**M18-B001 原 U/I/E 整条通过（新增1）；M17-A001 仍部分。** 复用 DEV87 精确冻结包（363源、原ASAR `5fd0df42…`、main `403245e2…`），不改产品源码/权限/需求。E5 为全新独立物理根和不同白/灰纸盒合成输入、新O/Q/配置/请求键；原 [DEV95 E4](../M17-M18_DEV95_20261209/README.md) 及所有旧根未打开或重发。E4实际工具包装原字节纯红→绿、当前实际宿主回执完整核证及错误负例，23/23 final、31/31 输出、26/26 观察器、37/37 原有限协议，[静态前置](E5/evidence/a001-e5-final-static-preflight.json) 不冒本轮真实行为。

## E5 真实普通链路

- 真实 startup/原全局 Bot 两个模板区、6官方 Bot/一六岗团队、Agent Settings、Skills、原普通Task、一次真实开启委派全部通过。实际唯一新自然语言输入，从原普通 M14 真实原生回合触发 `wy_targets` 及两个独立合成 `wy_delegate` 工具，严格核同真实原键、原host item/output、profile/revision、真实两child receipt，独立 read/shared，不增加虚构 BotWork/Run/admission/成员许可。
- 原父真实 user turn `65c4b21c…` **completed**，两个不同子Task实际 native turn `21d4193a…`、`4d646cbd…` **各自 completed**。实际三原回答、两真实 `delegation`/initial `attempt` 各一、各 resultRevision1、分别真实 native binding 和实际已完成会话/结果。 [原真实 App 显示双方已完成与精确结果](E5/actual-e/actual-only-new-ordinary-two-benign-delegations-failure.png)（截图同时如实保留后续失败提示）。原实际6本机响应（3实际普通工具＋父原文本、两child原文本），不把固定本机文字冒外部供应商或真实模型自主推理。
- 后续普通白子结果通知真实从同一原父旧gen1结束后正常在同原 binding/native 的 gen2 重开及 resumed，白 result 原通知已实际发行、原state delivered 但模型回复未完成：外围 observer 错假设每Task只有一个 `capability_runs`，拒绝第二合法原父run。白 notification turn failed；灰 notification 仍 accepted/queued_for_parent、未实际原生发行；没有两条 acknowledgment。原父原业务及两子 completed 不改写，原失败、灰待交接保留，**严禁打开或重发此原根、原通知或旧业务**。[真实原结果](E5/actual-e/root-result.json) · [6真实本机响应与两个原child](E5/actual-e/a001-fixed-transport.json)。
- 独立 [闭库全证](E5/evidence/independent-E5-closed-two-children-partial.json) 确证原三 native 物理会话及三个原文本、原完整工具回执、原父新gen2原native，同一具体 Task 合法多run；170全表逐SHA、原Q逐行/134原件/651私有文件无holder、8本轮准确原native物理身份停止、42 leases释放/11 activities终态、三端口清、App PID20567 正常exit0／无渲染错误。5原turn/3 binding/24items/2 delegation/2 attempts/4 run/8 process，其他33安全计数皆0，0实际外部供应商/secret/application/Bot违规。真实失败属于测试观察器拒绝，未证产品权限或运行本身失败；不拿该错误当正式通知通过。

## B001 原合同整条裁决 +1（而非 A001 通知整例）

原 B001 预期“仅有 Bot 模板、团队模板，无公共工作流库/固定启动/个人 Bot Home；原入口与 M14 普通/临时委派可达，不产生 Bot Run”，三步第3为查全局/项目导航并**尝试**普通委派，未要求原两通知最终 native 回复/逐子历史详情。原 [DEV07 B001 U/I](../M17-M18_DEV07_20261207/initial/B/coverage-final.json) 已 PASS（真实NavigationStore/组件、真实 M14 host/SQLite原父子、无Bot）；当前同包真实 E 如下：
1. [全局6 Bot](E5/actual-e/01-global-bot-templates.png)、[一官方六成员团队模板](E5/actual-e/02-global-team-template.png)，两顶层入口无独立工作流；
2. [Agent设置](E5/actual-e/03-original-agent-settings.png)、[Skills](E5/actual-e/04-original-skills-directory.png)、[原普通Task](E5/actual-e/05-original-ordinary-task.png) 均由真UI打开；
3. 同 exact DEV87 ASAR/main/source 的 [DEV88 已执行项目群入口](../M17-M18_DEV88_20261209/actual-e1/b022-b024-actions-result.json) 与 [真实项目群图](../M17-M18_DEV88_20261209/actual-e1/b022-current-v2-history-choices.png)：两个独立项目真实三次 `sidebar-bot-group` 导航，实际群和原页面可达；E5 原普通自然语言临时委派实际一次，真正两个 child及父原回合均完成、两回执真实可见且无 Bot Run。当前 shared AgentWorkspace/导航源及原各 SHA 在独立 `B001_adjudication` 内逐项核对。
因此 B001 原三个步骤及原 U/I/E 满足，整例计1；其余后续通知/子会话实际详细查看属于 A001 原合同未闭，**不以 B001 结果宣称 A001 全通过**。终版影响回归仍必要，并保留本轮原业务失败图。

## A026 进一步工程设计但不改已确认业务规则

[A026 直接交接安全设计（待责任语义明确）](A026-design/design.md) 及 [当前真实源码依据](A026-design/source-evidence.json)：现行 generic Attempt 验证当前有权上游和各实际依赖，正式 host-only native 仍明确只让根负责人派发、完成成员不自动重开业务。最小可选数据提案只引用同封存图和当前真实成果/授权段落，不新建任意任务或扩大权限、Host确定性核；真实提出者/物理派发者/合同确认者分别记录。需明确是接受原 L 在已存在合法通知回合做实际派发和确认，还是必须 A 本人作为后续合同责任且无需 L 实际turn；后一语义涉及现有完成门/M14物理parent与确认生命周期，不擅自降低或重开完成成员。此为新工程分析，不作为正式产品实现或通过，不改 PRD/已决需求或请求扩权。
