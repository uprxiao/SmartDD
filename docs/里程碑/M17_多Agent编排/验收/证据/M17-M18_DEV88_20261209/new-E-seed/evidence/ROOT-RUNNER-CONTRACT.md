# M18-B022 / B024 原合同最后真实 E（准备就绪，尚未执行）

仅协调者获准启动已隔离的专属真实包；本人/系统步骤留最后。本文件及驱动不会启动 App、选择 native 下拉、确认 JS/native 弹窗、调用供应商、执行模型、改变真实权限或发出任务。不得用 DOM mutation、隐藏业务 RPC、CDP Page.handleJavaScriptDialog、设置值/dispatch event、模拟键或代理同意代替系统真实操作。若无法确认精确原生前台/权限/回执，停止保留缺项，不重复未知。

## 精确文件和启动

- Root /private/tmp/willyou-b022-b024-dev87.Johglu; HOME=home, userData=userData，全新私有实际生产库 170 表，3 Work / 4 immutable requirement rev / 0 confirmation，38 安全表全零；闭库物理 DB SHA 0f5f63eca696ea81676a7abdb58b8aab4ea212956a65499ce7b93228d5a5ae25；初始 worker PID 353 exact stopped、lsof 0 holder、无 WAL/SHM、独立 integrity/FK 绿。
- driver/b022-b024-actions.mjs export PACKAGE_DEV87, createB022B024Session；固定实际 package manifest/ASAR/main/exe/host helper；不能用另一包自动替换。
- driver/audit-b022-b024.py 只读 exact 136不可变表、38 safety、142 文件；只允许准确本轮1个 current V2 local-user confirmation 和1个 draft-cancelled事件/原Work state（相应 phase）。
- python3 driver/audit-b022-b024.py before 基线已实测通过。Actual App PID、出生、目标、程序真实 identity、root/home、端口保障由 root 包装器独立核；只用原句柄正常退出及物理排空审计。
- 第一次 App 同一 PID/BIRTH bounded startup wait：python3 driver/audit-b022-b024.py startup1 PID BIRTH。仅已知本地目录 init 31 元数据；ready=false 等同原实例，真 ready 输出保存为同根 startup1-anchor.json。不要为目录扫描重新启动。没有未授权任务。
- 实际 driver callback auditBusiness(phase) 返回 python3 driver/audit-b022-b024.py live1 PID BIRTH STARTUP1_ANCHOR PHASE 的 JSON。Phase 常量 baseline / B022-confirmed / B024-cancelled / both。该 guard 不写 DB。

## 第一次真 App

    const s=await createB022B024Session({app,packageInput:PACKAGE_DEV87,output,runGuard,auditBusiness});
    await s.openControl();   // P2独立已取消历史，普通UI，不冒本次被测取消
    const old=await s.openB022History(); // 只普通导航、点历史，返回真实系统handoff
    // 系统操作1仅由真实获准前台/本人：在 exact App native selector 选 V1。
    const current=await s.observeB022V1AfterNative();
    // 系统操作2仅由真实获准前台/本人：实际选回 当前 V2。
    await s.observeB022V2AfterNative();
    // 可选实际同一合成 V2 精确用户确认，只本地不派发：
    // await s.explicitLocalConfirmV2({perform:true});
    const cancel=await s.prepareB024NativeCancellation();
    // 系统操作3仅由真实获准前台/本人：点击「取消工作」并确认精确提示。
    await s.observeB024CancelledAfterNative();
    const phase=s.getPhase();
    s.finish({complete:true}); // 仅第一App观察步骤完成，非整例，尚需实际重开

- 唯一入口 [data-testid="bot-group"] [data-testid="bot-requirement-card"] select 选项实际 V1 值=21c43431-32e6-4212-a16e-a5762abee528，当前 V2 值=''。旧稿卡片无修改/确认/取消控件，原V1确认负例实际生产拒绝已证；确认前合法负责人准备按钮属独立当前 Work 准备，并非旧版授权，不点击。不代系统选择。旧V1与V2原文、独立AC、同名不同实际附件digest均逐核。
- B024 系统确认：唯一卡片「取消工作」button（driver不点击），原 Work 3e66cf49-6fd2-4932-a8fa-8ec47c1f0b7c、原 rev ab40afe3-d35c-4628-b0e0-ef94d483b2ea；实际系统弹窗文本「取消此未受理 Work？原需求和历史会保留。」。native handoff 的点是 renderer viewport，不是系统屏幕坐标；真正前台凭准确 App/窗口身份和实际工具回执。一次正常合法确认，不重新点击，不绕过。结束后只读正向证明 same original cancelled/noRun/原稿未变。

## 第二次真 App（必需 B024 重开）

第一次 App 原句柄正常退出后同根执行：
python3 driver/audit-b022-b024.py closed1 PID BIRTH STARTUP1_ANCHOR PHASE（物理 lsof 无 holder，无 WAL，保存 closed1-anchor）。
同一物理 root 新真 App，明确新 PID/BIRTH，startup2 PID BIRTH CLOSED1_ANCHOR PHASE，精确只加一实际 host epoch 与已知 25 startup local released leases/已知32 Registry、实际安全元数据，第一次所有业务行原样。存 startup2-anchor。第二次 auditBusiness(phase) 调 live2 PID BIRTH STARTUP2_ANCHOR PHASE。

    const s2=await createB022B024Session({app,packageInput:PACKAGE_DEV87,output,runGuard,auditBusiness,reopened:true,initialPhase:phase});
    await s2.observeB024Reopened();
    s2.finish({complete:true}); // 同原已取消历史一版，与第一次精确收据/原件一致，无继续/无再请求

正常退出，closed2 PID BIRTH STARTUP2_ANCHOR PHASE，所有原业务与第一关闭 phase 原样、绝无新任务/Run/预算/供应商。Native system evidence 由操作者单独实际记录；本驱动只是原生操作前后的真实 App 观测，不独立证明系统输入。
若系统工具不可用，保持本轮未发行的 root 原样，先不启动或停止发生在真实边界前；保留不足，不重复旧根、Unknown 或错误发行。

## 原合同判据

见 B022-B024-original-contract-and-continuity.json；DEV44/47/87 的6个主要完整源文件逐SHA一致，RequirementCard 与 LaunchPanel JSX exact sections 完全一致。B022 既有 DEV45真实 current 修订/确认与 DEV48同一原V2唯一预检受理；现在只欠上述旧 V1、真返回当前E。B024 既有 DEV46原 prepared withdraw/accepted 同收据及A014/A016竞争和原键，DEV87 A056已正式真实授权取消/物理收尾。只有本新系统确认、实际取消、真实重开历史均经核验才按原 U/I/E 整例通过；不另需真实外部模型。不虚构其他工作/角色/系统权限。

本新根专门修复首轮外层启动 PATH 漏本机已知可执行目录的问题；实际启动前协调者须独立核准确实际 PATH 对已知本机 Agent 工具发现目录的正常包含，不能靠启动后重试或放宽 discovery 守卫。原首轮红及同旧物理库闭库完整性由 prior-failed-root-reference.json 引用；新数据库/原Work/原需求均非旧库复制。
