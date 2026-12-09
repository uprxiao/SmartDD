# M17 A039/A061 真实 Git 集成状态只读复核（DEV106）

原 A2.0 A039 为 I/S：初版未集成、原同工作树 V2 修复及独审、完整初版+返工谱系、另实际冲突不得交付。A061 为 I/S：四真实私有宿主断点（候选/审核PASS/Git/交付回执）及原恢复/不重发。T2.0 §5.5（190）要求真实 clean HEAD 与输出范围；§5.6（222–224）明确专属集成基线/完整谱系、真实冲突/进行中 merge/rebase/cherry-pick/分支/工作区状态检查，普通 M14 独立结果不随合并门而阻塞或重跑。当前原账两条均部分；本次只读，无新计数。

## 真实静态缺口与已保护边界

1. `m14-git-artifact-authority.ts:31–46` (SHA204e1356…) 当前提交证明确切 actor/workspace、物理 root/common、登记 branch、候选 HEAD、祖先和普通文件 porcelain clean；**没有明确 Git 原操作状态检查**。干净文件/已解决 index 状态并不等于原 merge/rebase/cherry-pick 已完成，不能把两者合并成同一判据。`artifact-service.ts:24–35,53,64–69` 已在新提交准备与实际持久事务内两次调用物理 proof + DEV106 必选范围核验，不需要新增业务发行或扩大权限。原同键已封存历史只返原收据，不重新声明当前集成完成。
2. `m14-git-input-authority.ts:38–46,94–135,246–258` (SHAe8df5afd…) 当前后票/集成 dispatch、child/admission、verifyCandidate 核当前输入、真实物理、同仓库及祖先/实际 base/范围，但没有当前工作树未完成操作显式 gate；当前 child 也未直接核登记 branch（实际新候选发布已由上一层检查）。显式集成可在输入尚未 merge 时合法准备，仅提交候选须真实合并前置，不能一律要求集成前已包含所有前置。前置源封存对象/历史读取不应因其今日工作树后续操作而失效。
3. `GitWorkspaces.cleanBoundary:71–76` 与 `checkMerge:199–225` (SHA98a8f637…) 已明确阻断已列5类 operation marker、unmerged index；普通 commit 在确认干净之前也查该边界，受管 Work 的普通宿主自动提交/恢复新效果仍明确拒。`checkMerge` 已检查实际 parent branch/head 不变、实际冲突标记及已有提交；其普通 M14 patch-equivalence/已存 attempt-range 合同**不是正式 Bot 完整候选 lineage 授权**，不应把普通 M14 合并核验 pass 单独当正式 Work Gate。当前未全覆盖原正常 Git sequencer 状态（对比下一点），读取后未重观察 operation state；不属于全部无保护。
4. A047 `registered-workspace-cleanup.ts:108–114` 已有较全8项只读操作状态（含 REVERT_HEAD/sequencer/BISECT_LOG）及 `lstat` 仅 ENOENT 才表示不存在；它的其他清理专属禁令、忽略文件保留、物理同一核对不应被复用过程弱化。`historicalSource` 明确只读已封存准确 commit，**不要为堵当前候选而检查历史浏览今日 HEAD/工作区是否 clean**。
5. `NativeDocumentWorkRuntime.taskContract:85–90` 当前仍拒未经实际原生资格的项目写/implementation/显式 integration。上述是实际服务中缺失的**业务状态判据**，不意味着已实际接通模型写入路径。不得更改该边界、原 native 资格、任何系统授权；A039/A061 正式完整依赖仍缺原专业作者/独审/实际合法集成和适用真实恢复。

## 最小复用型修复建议（不在此实现）

- 从既有8项列表及 `--git-path`/unmerged-index 检查抽一个只读 Git operation-state inspector；以真实 verified current worktree 为输入，正常 resolve Git 返回的实际登记路径，状态不明或无法读取保持阻塞，不能自行改 Git/清目录。同步/异步服务可共享同状态集合/判据与各自原 bounded read adapter，不重复维护名单；保留当前只本地、无辅助程序/无网络/无任意命令约束。
- 在新当前 `verifyGit` 及有实际 Git 输入的 dispatch/current child/admission/verifyCandidate 合适边界核 operation state，当前实际注册分支/HEAD/原 base/范围继续严格一致，提交回执前重核当前状态；只对当前实际目标，不能以今日源工作树状态拒已有准确历史事实。对显式集成启动区分未合入前置（合法任务本身）和另一未完成 Git 操作（必须阻塞待处理），不改变原 role 权限或自动合并。
- 使 `cleanBoundary` 与普通 `checkMerge` 共用原操作判据并重核当前状态，保留普通 M14 原用户未提交材料和独立结果语义。已确证旧 commit 收据的恢复只登记其历史事实，不能在当前 operation 未完成时发出新集成/交付、不能自动继续或清理原未知。

## 真实正常 Git 边界补验建议

新合成普通 TXT 私有仓库及真实登记 linked worktree，沿旧实际 GitWorkspaces/DEV106 合法 scope 和生产 read-only 验证器；不生成攻击性仓库、不手工写 .git 状态、不调用模型、远端、用户项目写接口。

- 正向：已完成的普通 clean 当前候选、合法依赖及实际确认的完整合并谱系，保原 SHA/branch/原登记范围与正常结果；复用 DEV106 原四项及三级合法继承，不重复旧红。
- 真实正常 merge 冲突（另一自造两普通文本分支）、普通用户已解决但仍未完成的真实操作、真实正常暂停 rebase/cherry-pick：各取实际 Git 状态和原当前 HEAD/branch/index/文件摘要，只读 gate 返回阻塞，不做成果保存、交付、自动 Git 效果或真实新派发。已有 `git-workspaces.test.ts:87–99` 真实 linked cherry-pick（无手改状态），先继承其 before/after；77–85 的直接 marker 单测不是实际物理 Git 操作证据。现有 dirty/错误branch拒也是正当的既有保护，不为制造新红放宽。
- 经测试所有者正常明确完成自己的私有操作后，同真实对象观察状态消失、合法候选/普通 merge check 恢复；保留当前实际完整 lineage，不伪造 PASS。独立 linked worktree 及历史封存对象读取不受另一当前未完成操作牵连。核观察前后原文件、index、refs、登记和完整业务/意图计数无变化。
- A061 只按现有 DEV26 原合法回执/真实 cut 所证范围续用；若以后再做原某断点，须有明确实际自己的私有进程正常授权故障注入和原同键，没有新资格/未知重发。局部 operation-state read-only 测试不是 A061 全四真实断点或 A039 实际专业复审/集成通过。
