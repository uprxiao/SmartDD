# DEV87（2026-12-09） A056 原取消与实际排空全合同复验

**正式通过 A056 一条（原基线）。** 原需求、原型布局、A2.0 的 108+79 条、权限策略均不变。该业务使用真实本机进程、目录、Git及生产宿主，专业 Agent 传输使用固定受控本地工具；本条不假称为实际外部供应商/模型或真实专业权限验证。未发送外部数据、不打开历史 DEV47 原请求、不安装日常 App、不提交或发布。

## 原两次业务红与实现
- [DEV86 保留原两真实业务红及第一次修复](../M17-M18_DEV86_20261209/README.md)：原活动已经排空但 Work 仍 paused；第一次精确 drain reconciled wake 修复复验通过。随后发现另一个已取消 Work 的原结果通知迟到仍 accepted、从未发行。
- DEV87 只针对已 cancelled 的原 Work、原取消收据/最终事件与原子任务/原尝试/原结果绑定及精确 never-issued original notice，使用现有队列取消途径、留一次原因收据，原结果不冒消费。不放宽资格、权限或未知处理，不动其他 Work/普通任务。恢复仅唤醒原精确核账，不重发原运行。
- 原两断言红→绿，五定向，560相关通过、2既有跳过，双类型检查0、冻结363源；真包6项 native smoke、主进程 403245e2…，ASAR 5fd0df42…，renderer 逐字节同 DEV86。[red](unit-original-red/vitest.json) · [green](unit-green/targeted.json) · [regression](unit-green/regression.json) · [package](build/packaged-hashes.json)。

## I/S 同原完整验收
- 新根同原断言不删，真实同成员/资源队列、物理活动工具后代、独立真实普通 PTY、两独立后继 Work。原未发行取消无新实际调用且留原历史；活动取消后仍 stopping 且后代实际存在，下一同成员 accepted 未发；只有正常物理结束、实际组空、准确原队列释放135后下一原领取142；两取消/两交付。原已取消 Work 的迟到原结果通知仅准确退役一次，原结果 rev1 保留，真正常物理结束后两独立工件保留。独立15原进程身份已停止，15安全查询为零，普通PTY正常退出0、四真实 Git worktree保留。[原同断言 1/1 全部阶段](A056-I-S/evidence/closed-green-independent.json)。

## E 真实 App — 唯一取消操作与最终只读判据
- 新闭库，原暂停/已受理未发行队列、两原独立已交付 Work。源及包身份固定；171表，原263文件与两个各27表作用域预锚。真实 DEV87 打包 App 一次启动，精确 HOME / userData / PID86979 / target；全171表首启就绪核验。实际到原 Work 信息页、真实控件录入固定独立测试原因、**唯一一次真实取消点击**，同原 Work 到 cancelled，等待实际原stop意图2、原result revision1、原通知 canceled、0 pending。实际截图明确已取消、同界面独立 Work 仍已交付。[前](A056-E-run/a056-before-cancel.png) · [后（原审计失败时保留的真截图）](A056-E-run/a056-ui-failure.png)。
- 不改写原驱动红：取消业务状态/回执已完成后，外围全表核对器漏列 M14 agent_turn_changes 导致原脚本 exit1，停止依赖动作、原App正常退出0、未再取消或打开。闭库独立原验收脚本原样 PASS：原2独立 Work 各27表 SHA 不变、263原文件全同、16安全计数全零，原唯一 cancel/final / 原 child 真 canceled never-issued / 原晚通知 exact once canceled、无新 Run/预算/任务。补充只读全171表核对仅严格接受从空前缀追加的原 child 与原 lead notice 两条 incomplete 差异历史，原 turn 均 canceled、无 run/native/start/snapshot/files，任何其他内容仍拒绝；原全部其余行约束不变，实际闭库全量通过、只读前后 SHA 不变、三个数据库无人占用且无 sidecar。**不重发不复开、未用 DB 代替 UI。** [原驱动](A056-E-run/root-result.json) · [独立原核对](A056-E-run/independent-postcancel-original/result.json) · [补充闭库171表](A056-E-run/root-post-closed-corrected.json) · [真实 PID/占用](A056-E-run/root-exact-physical-closed.json)。
- 前次私有 seed 的断言将 actual queued 当作 running 导致观察红，以及一个下划线路径不符守卫的静态预检（该根未执行），均保留；不视为产品红，不补发原动作。[seed 红](A056-E-seed-first-observer-red/evidence/closed-seed-observer-red.json) · [未执行预检](A056-private-preflight/dev87-unexecuted-path-guard-preflight.json)。

## M17 余项只读复核，未增加用例数
A033 缺同一实际原生专业稿件/审核绑定和真实证据缺失后的结果，不以模拟补；A085 缺同绑定实际 ACL/Git 对应完整文档型；A048 缺同一稳定实际并发/物理资源关系，两独立历史不拼为同时间。原业务合同与真实证据缺项保留。[独立 A033](M17-static-remaining/A033-static-review.json) · [独立 A085/A048](M17-static-remaining/case-adjudication.json)。

追加独立只读复核：原 M14 差异表来自空前缀、只有原两个取消回合的无快照/空差异 incomplete 历史条目，来源对应生产 turn.ended→finishDiff→report；独立原闭库全量证明及同次截图判断通过。[独立原前缀与生产因果](A056-E-run/independent-postcancel-original/turn-changes-prefix-proof.json)。
