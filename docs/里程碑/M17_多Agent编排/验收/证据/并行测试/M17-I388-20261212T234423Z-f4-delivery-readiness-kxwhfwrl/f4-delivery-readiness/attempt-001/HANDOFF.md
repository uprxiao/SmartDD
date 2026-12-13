# I388 · A021、A043、A044、A045 下一轮验收交接

先用已验 A77 的 I362 补 A021 两位作者实际依序写入同一文件。A045 有一条独立小型 Node 软件路线，复用 I324 正常 owner 与 IES378 的闭库取证。A043、A044 共跑一次全新的 D21/F2 正式项目，保留独立 28AC 两轮。四条仍为部分通过，本轮只读复核，新增正式通过 0。

[原 F2/F4 和验收合同](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/测试用例.md:12) · [执行与缺陷记录](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/执行与缺陷记录.md:503)

## 1. A021 · 现有 I362 可直接跑正式正向

协调者持唯一 UI，若 I362 私有根尚未实际创建过 `runtime.*`，可用原已验入口。A77 清单 `c611b6ce5029c91b440e54992f8a2154e08120c5cd20deaab340e1f883c5e33d`，ASAR `2badc2617c7e69287a67b3d74f2d7f463c202b8e41d9dfe0c5eac15e794ac384`。命令用于后续协调者执行，本轮没启动。

```sh
cd /private/tmp/willyou-ordered-author-followup.0ffssikx
/usr/bin/env -i LANG=en_US.UTF-8 PATH=/opt/homebrew/bin:/usr/bin:/bin /opt/homebrew/bin/node owner-a77.mjs --verify-package c611b6ce5029c91b440e54992f8a2154e08120c5cd20deaab340e1f883c5e33d
/usr/bin/env -i LANG=en_US.UTF-8 PATH=/opt/homebrew/bin:/usr/bin:/bin /opt/homebrew/bin/node owner-a77.mjs --live c611b6ce5029c91b440e54992f8a2154e08120c5cd20deaab340e1f883c5e33d
```

- 两个负例沿用 IES295 的真实 A73 拒绝与零 Run/尝试/真实 child，再附 UI346 的 A76 原计划逐字复验。实际诊断分别为两处 `write-overlap` 与范围外 `schema-invalid`。A76/A77 的 `plan-service.ts`、`plan-validation.ts`、`admission-service.ts`、`m14-git-input-authority.ts` 逐字一致。`host-tools.ts` 有新增准备链和工具逻辑，`native-profile-qualification.ts` 有当前角色变化，正向仍取 A77 实际证据。需要额外当前负例证据时，复用 UI346 的相同原输入走 A77 U/I，保留 E 的历史归属。
- 正向按 I362 的实际标记分段封存。A 自测、候选、B 双维录入，宿主第一次专属集成，B2 当前集成版审核与安全释放。随后 C 唯一签收且真实工作副本 BASE=第一次集成 SHA。核 C 只改 `state.mjs` 的第二项、第一项保持、实际提交/原自验与安全释放、D 同版独审。第二集成再核两个字段均 true、真正独立树和 B2 新原生回合。核登记项目真实原 HEAD、暂存/未暂存/未跟踪字节前后相同。原回执字段投影不全时沿同一 M14 关系读取，未知保留原键。
- 该驱动额外等唯一交付。A021 本身只要求合法有序两票、真实领取当前基线和不争抢资源。若交付停在另一个未满足业务门，仍可保留已取得的 A021 子步骤证据。只完成领取或 `preserved=false`，均仍缺第二次实际修改。脚本在 launch 只选择一份 Codex Profile，原 F1 的另一真实已批准执行器仍需按本条直接适用的证据核补。可用另一合格执行器担任与本条实际工作匹配的独立审核角色，两位软件作者保留现行实际获准 Codex 作者资格。不要为补证改变原已冻结身份。I362 当前脚本一次性，存在旧现场则保留原件，不能在同一根重发或重用输入。

[I362 静态入口及监听回执边界](/private/tmp/willyou-ordered-author-followup.0ffssikx/HANDOFF.md) · [UI346 原两负复验](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-UI346-20261212T215053Z-current-plan-refusals-_g2_pvx2/README.md)

## 2. A045 · 准备就绪后用小型 F4 软件链，单独保留负对照

I324 已具真实 A75 静态 owner、冻结小 Node 夹具、入口和真实 case/report 断言。它绑定 A75，不能直接拿它启动 A77。协调者在独立新根重绑定 A77 冻结输入、实际编译产物、原签名、现行 UI 与观察器。沿用批准模型配置的普通入口，保持 F1 数据和实际批准另一执行器。若该资格未就绪，先跑可自主的 A021 和本地 F4 反证复核，软件 F4 留专门窗口。不存在要求 A045 使用 D21 全部 28AC 的前置。

| 实际阶段 | 最少重复成本与必须留取的证据 |
| --- | --- |
| 第 1 步 提前申请 | 软件原 A 已完成实际传输、自测和候选，但 B 仍待专业审核。由原实际 L 经正常受管工具发 `wy_work_request_delivery` 一次。保存当时原 Work/Task/Turn/当前候选/门状态，B 审核及时间序关系，读取确切拒绝原 body，零提前交付意图/回执。若 B 已过或只是读周期拒绝，保持缺项。最终门已齐后 L 仍在活动时只见待排空，保存此间零 `work-delivery-verified`。 |
| 第 2 步 专属集成与独立终验 | 使用 I324 小 Node 方案的同一软件 Work，A 真实代码候选和自验，B 真实两维；I 走 Host 专属集成并验证，B2 独审集成该版本。C 产生真实独立用例，P 独立审两 AC 覆盖。Q 用冻结的两个不同审批/调用分别执行同 SHA 的 `final-first`、`final-repeat`，每次实跑完整 AC1/AC2，保留正/负标准输出、实际整数退出、各自报告和批准运行环境，真实只读快照/独立 scratch 证明。复核 report 与当前 SHA/tree、用例/规格/覆盖/角色精确关联。I362 的同版两维代码复审和作者 self 报告可为其原业务留证，它没有独立 Q 最终测试。 |
| 第 3 步 父收据、已知失败与 UNKNOWN | 正向由同一实际 L 读取完整当前结果清单和分片，留原 M14 relation/attempt/resultRevision/父收据、`queued_for_parent` 到同 receipt `delivered`，原通知同原键无重发、原进程和准入排空。复用 IES378 的 A77 文档清理和 `verify-closed` 闭库检查结构。已知失败保留案对案原 M14 和错误；IES378 已证明两条旧通知真实退队、四条当前通知终结，早期 A76 真实已知旧失败保留。真正未明的关系必须单独负向 F4，原 `unknown`、时间/键不变、无安全交付、无重复发行。归档的生产工具 + SQLite 同组已有 `queued/failed/rollback/unknown` 控制，对正式产品的未明状态出现和关闭仍分层。若需要 S，在新隔离异常 Work 上使用已有明确授权的单一传输丢失或受管进程门闩，观察真实状态保存。仅保留未明必须人工补证的结果，严禁拿实际已知失败或 `[] = []` 填 UNKNOWN。 |
| 第 4 步 同键 | 等 Gate 齐，由同一原 L 活动 Task/Run/Turn 第一次请求取得 `awaiting-original-drain` 收据，重新读当前原上下文和必要分片后，同一 `clientRequestId`、summary 和事实再次实际走产品工具。两个真实工具项、两个 before-effect 读取回执、同一意图/receipt，安全排空后 ONE `work-delivery-verified`。只在正常关闭后查现有历史原件。产品 `requestDelivery` 同键摘要包含源 Turn 和当前状态，已交付后或不同回合的新工具调用不属于这个幂等正例。 |

I324 `tool-proof.mjs:78–111` 可复用，封存前核原提前拒绝是否与成功工具处于同一实际 L 回合。若同回合存在第 3 条早期 `before-effect`，需用两次同键真实请求的时序与收据关联筛选准确两条，不能对同回合所有 `request-delivery` 的前置读取一概断言只有两条。此为读取/观察风险，本轮未证发生。当前 I324 原型要求观察到至少一个真实 `queued_for_parent`，亦不能用后验页面状态来补。旧 I318 为受控非软件同键和提前拒绝，继续保留 U/I。A77 `work-runtime.ts:207–220,223–278` 和 `work-control.ts:115–126` 已定位真实源、同键、原通知事务和终态；`missing-output-supplement-regression.test.ts:1468–1549` 的失败、未知、回滚有可直接核的真实主进程逻辑和 SQLite，原角色/传输仍按受控范围。

[I324 实包迁移入口](/private/tmp/willyou-release-owner-ready.2f0ogmkl/HANDOFF.md) · [I318 同键受控证据](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-UI318-20261212T205354Z-independent-release-qa-muw944x6/README.md) · [IES378 A77 真文档闭库](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-IES378-20261212T231309Z-result-notice-retest-gk8wspbe/README.md)

## 3. A043、A044 · 同一正式 F2 正向配独立负对照

在批准的 Python 验证环境恢复后，从新隔离 D21 项目同时补两条。最后已封存 I302 的 Docker 版本查询实际报 EOF；本轮没测实时状态。用冻结项目的四文件 SHA 对照，按原授权给作者规格及实际任务，独立 oracle 保留在 QA/批准运行器的私有作用域。开始可见 0/28 的原空业务对照，历史两次 28/28 只用于复验冻结入口。

- **A043。** 在正式 Storage 独立票的当前真实工作树，实际观察 `service` 缺失且确实由非当前前置未来票承担，完整保存当前树、签发材料和不适用本票集成测试的延期事实。作者当票真实自测、指定具体独立代码审查均完成。对缺本票产物、已明确前置、无人负责的原必需文件分别实际运行并保存红或阻塞。已有确切 U/I 控制可按同冻结源码复用并保留受控边界。最终锁当前正式集成 SHA 按 A044 的真实独立 QA 跑全部 28 项；该结果同时补 A043 第 4 步。
- **A044。** 等最新四类或等价多票全部真实完成及集成。实际 QA 独立核准确最终 SHA/tree、冻结规格及当前版材料，在真实批准的运行环境检查启动就绪、正常和异常业务、持久化和清场。用新的独立受控快照重跑当前同一 SHA 的全 28AC 并保留作者测试的单列原证。每次真实报告需 28/28、实际入口/身份/退出、前后 SHA/tree/字节一致和无开放业务问题。F4 Node 两 AC、旧 D22/D21 产物、仅运行历史 oracle、I362 两次专属集成都不能代替本次正式 F2。若此轮 F2 也满足 A045 的真实原提前拒绝、同键、队列和安全终态，正向软件阶段可共用；无需等待 F2 才开展小型 A045 F4。

[D21 冻结输入清单](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/技研/实验/D21/frozen-business-SHA256SUMS.txt) · [T1.0 票级延期规则](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/技研/技术方案.md:194) · [I302 已封存环境状态](/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-I302-20261212T202409Z-approved-python-readiness-3y4fzijo/README.md)
