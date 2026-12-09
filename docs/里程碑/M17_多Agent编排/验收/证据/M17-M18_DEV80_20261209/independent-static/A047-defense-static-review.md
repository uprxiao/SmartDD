# M17-A047 独立静态复核（非 I/S 执行）

本次只读生产当前源码，源文件 SHA256 列在同目录 `A047-defense-static-review-source.json`。协调者还在实现/测试，故该哈希只说明本轮阅读内容；不是最终冻结包或测试通过证明。未运行 App、删除、供应商、端口、原生操作；未读真实运行库、用户原材料或其他执行者活跃库。未修改生产/公共验收账。

## 原合同与实测边界

原 `测试用例.md` M17-A047（F5、I/S、R06/R09/R19/R26）：①核真实 owner、路径、物理组状态、保留政策；②明确获准且已核安全的原独立资源正式清理；③未知/未收尾、其他工作及用户原路径保全；④重开检查旧版本、原收据及历史。当前设计默认保留，只有本地用户明确选定已经交付的一个合法登记工作副本；不存在自动清理周期、未确认删除或清理用户目录的语义。不得把这些源码证据直接归为 I/S 通过。

| 原步骤 | 当前真实生产入口与静态判断 | 仍需亲证 |
| --- | --- | --- |
| 1 | `botWorkspaceCleanupSchema` 严格 Work/Run/workspace/版本/预览摘要/原请求键/原因/confirm=true；`collect` 核现行授权、真实交付及原 host 收据、Git 原创建、开发者角色/原委派/回合、物理进程/组、admission 排空、实际结果及消费、其他资源/文件恢复；`inspectRegisteredWorkspaceCleanup` 核真实 Git 独立登记、原物理根/base/head/分支、未提交/未跟踪/忽略和未收尾。 | 新私有、全真实本地 Git/Work 服务和既有明确 F5 受控前置；不得将受控 transport 当实际原生资格。相关真实物理出生与排空有独立证据。 |
| 2 | `cleanup` 先重核预览，SQLite immediate 事务持久化 local-user 原确认事件，再持有原资源窗口，既有 Git command 所有者对**该一个登记副本**一次正式 `worktree remove`（无 force、无分支删除、无任意命令输入）；随后实际物理和登记核对，原状态/host receipt 同事务入账。 | 实际新自己合成 repo/target，原合法确认语义；清理前后目标真实路径/唯一 Git 注册变化、原分支/精确提交存在，主目录及对照资源、原 history 原值不变，不以 SQL 状态冒物理动作。 |
| 3 | 未交付、未安全 drain、原真实消费不明、未 resolve recovery、其他原登记资源、用户项目/任务/终端、非法原 Scope 均保留；原 pending/unknown 键只查，不重复执行，SQLite journal 对资源窗口持续有效。 | 正常产品路径的已创建合成未知/未交付保留和独立对照；不需要攻击性复现、权限提升或任何实际用户目录操作。真他人/原项目只用新合成对照对象，不尝试删除真实数据。 |
| 4 | `M14GitArtifactAuthority.historicalSource` 在 archived 路径仅走精确成功 cleanup journal、原 Work/Task/attempt/artifact/V/base/head/digest、当前授权、原共用 Git 对象物理身份；原 Artifact 仍以原版本 ref 读取。文件来源对 archived 不回退同名当前目录。原审核、版本、原回合、收据、失败历史不删除。 | 关闭并新开同隔离物理存储/服务后，原 Task/Work/Gate/Artifact/receipt/history 原键保持，旧封存 base/head 可真实只读显示/比较；正常当前 checkout 不再开放；并证明对照未改变。 |

## 独立复核中已被修正的保全项

1. `workspace-cleanup-service.collect` 当前 `actual terminal or neverIssuedTerminal` + 实际 `resultViews` 精确 `consumed/retainedVerified/consumer.verified`，对实际已发行者还需非空原结果和 `agent_delegation_attempts.notified_at`。早前可能遗漏完全缺失结果，现在已作真实来源核对；原未发行终态仍沿原合法合同，并未人为补结果。
2. `recovery-store.workspaceBusy` 当前未初始化/不明配额或原 checkpoint 未 resolved、写/复制恢复材料未 saved 时均保留；不再将 failed/conflict 但未交换视为可安全删除。无自动覆盖/丢弃材料。
3. `assertNoIndependentHolder` 当前除项目、其他原 Task、目录队列、终端/文件，还核其他非 archived `agent_workspaces` 与 `schedule_workspace_links` 已登记路径；旧资源不因没有新 Task 而误释放。
4. `registered-workspace-cleanup.otherDigest` 当前只核其他登记的稳定字段、不把对照 worktree 普通合法提交 HEAD 前移当副本消失。独立历史仍需实际保全。

## 剩余正常可用性（建议，不是扩大权限或要求新增验收层级）

- **普通文件面板关闭不等于退出文件会话**。`workspace-store.attach` 释放最后视图只 flush/stop watch，并保留 renderer workspace 和 lease；有 `prepareFileWorkspaceClose(scope,'save')` 但当前仅定义+单测、尚无普通真实 UI 调用；`FileService` 原 `draftOwners` 持续至 closeOwner。`FileService.workspaceBusy` 因此会继续保守返回 busy，有过查看/编辑的合法清理用户可能必须先正常保存、退出并重新打开 App，再核副本。这是安全保留，而非错误删除；当前卡片的“正常保存或退出该会话”可以更明确说明可实际达到的正常重开路径。後续若提供关闭按钮，必须只针对该精确 scope、走原保存/保全流程、处理实际并发关闭及未解决草稿；不能自动 discard、关闭全局文件、抹租约或按强制清理跳过。
- 当前 Git prepare lane 按已注册 `repo.path`，正常 F5 同主 repo 的独立 worktree 可复用；其他物理 repo/common 状态变更仍保守停止。原未知 journal 不自动补发。如果以后支持更复杂 linked worktree 共用主仓变化，采用一致的真实 common-directory identity 协调，不以放宽精确原登记为手段。
- `retention` 在原确认 pending/unknown 后返回原键，只读确认界面、不会自动执行。当前无新原作用确证时必须保持“待核/原键不重发”。若将来新增真正已停止原命令后的只读物理终态确认，也只能采用持久原命令出生/退出和原精确物理后置证，不是刷新重试。原 A047 普通合法完成并重开不要求另造故障注入层。
- 生产正向当前有意限定有实际 Git 封存成果、真实消费、真实排空的已交付独立 Git 副本（`historicalArtifacts.min(1)`）。没有足够事实者如实保留；不为完成验收扩大到未证明的其它策略、临时目录、清理周期或人工决策对象。

**结论**：在本轮实际阅读的源上，关键 normal lifecycle 和证据保全方案已经一致；已发现的四个主要问题均可见生产修正。仍需协调者执行原 I/S 精确物理正向及对照，未经此过程不能宣布整例通过。可用性建议不放宽原任何权限。
