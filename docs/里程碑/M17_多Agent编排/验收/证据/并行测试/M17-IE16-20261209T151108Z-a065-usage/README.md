# M17-A065 同一正式工作的实际计量

2026-12-09，`feature/0.1.8`，基线提交 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。按 A2.0 F8 的四个步骤执行。隔离实包 ASAR `e755bd4aea026e0544cfee940fd91575e1e6ca6ed8d1640e50d40a5932557634`。实际数据来自[上一轮真实交付的 A005](../M17-IES15-20261209T143410Z-provider-work/A005/修复后/actual-work.json)。本轮只读原库，全部故障注入使用私有副本且不再调用模型。

## 实际用量与原尝试归属

同一 Opus `claude-opus-5-5/high` 正式 Work 的三个宿主管理回合各有独立原生结果和终态收据。四类原计数依同一原生会话的前序结果逐项计算差额，总计 6,834,426 个 SDK 报告 token，包含缓存读取和缓存建立。SDK 列表估算合计 5.042812 USD，三个操作的实际费用均为未知。原 Attempt 精确关联中间一个共享负责人回合，引用 4,847,648 个报告 token 和 2.452637 USD 客户端估算。Work 仍只计各原操作一次。[实际原账核对](I/original-audit.json) · [独立按原计数计算差额](U-I/independent-source-deltas.json)

## 重放、冲突与丢失观察

实际三份 SDK 回执经生产观察器重建，与原摘要相同。逐个重放并两次结算同一原计量操作，未增加用量或记录，其他原回合的收据被拒。在独立副本为准确同一结果增加 27 个输出 token，生产写入唯一原生冲突及唯一预算冲突，保留原账和收据。当前冲突的第二笔及依赖其前序的第三笔转待核。另一个私有副本仅去掉第三笔原观测时，第三笔显示未知，前两笔保持，实际费用仍均未知。无默认费用金额或硬限。[重放与冲突](I/business.replay.json) · [缺观察](I/business.missing.json) · [生产集成 2 项](I/vitest.json)

同一冻结源的软件回归通过 88 项，覆盖客户端计量、SDK 原回合及界面的已知、冲突和未知状态。先前受控真 App 覆盖的冲突页与现行对应组件已逐行比对。另有较早独立真实 Codex 原生回合用于其原生观察口径，本批正式 Work 用量从当前 Opus 的同一原数据取得。[现行软件回归](U-I/current-regression.vitest.json) · [先前基线核对](I/related-baselines.json)

## 实际 App

使用同一已关闭的实际历史 Work 的隔离只读履历副本。复制时排除凭据，原项目、Task、Turn、Attempt、操作和计量业务数据均从原 SQLite 逐项比对。实际背景 CDP 的七次界面点击依次进入项目团队、原 Work 的工作信息及原任务用量。原 Work 预算显示三笔记录、6,834,426 报告 token、5.042812 USD 客户端估算和三笔实际费用未知。原 Attempt 只显示同 Task 与 Turn 的那笔共享操作，SDK 回执、模型条目和摘要均对应原 SDK 观测。另外两笔只在 Work 中汇总。页面无出站 HTTP，页面前后原计量证据相同。App 正常退出，原业务源未变。[实际 UI 回执](E/result.json) · [独立闭库](E/postclose.json) · [工作预算](E/actual-work-budget.png) · [尝试原用量](E/exact-shared-attempt-source-and-usage.png)

前三次保留原失败。第一份历史库副本未提供匹配的资源库标识。补齐后，外层测试策略与 Chromium 子沙箱初始化冲突。改走既有的常规隔离实包启动，保留产品自身沙箱，准备回合的 `workRunId` 空值又暴露验收驱动的错误假设。按原库保留准备回合的空值，使用原 Attempt 的明确 Run、Task 和 Turn 核对第四次实际页面。前三次均未执行被验收的页面操作。[第一份原回执](E/前置失败/first-result.json) · [第二份原回执](E/前置失败/second-result.json) · [第三份原回执](E/前置失败/third-result.json)

按原 F8 四步判为正式 U/I/E 全部通过。本轮新增一条正式整例。
