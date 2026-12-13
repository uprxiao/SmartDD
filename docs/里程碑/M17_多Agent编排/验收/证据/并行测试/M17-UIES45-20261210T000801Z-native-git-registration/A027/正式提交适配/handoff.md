# M17-A027 正式作者提交夹具材料

正式代码 ASAR 2efea92184fbb26d948a9bb7b90090163359234575a0c553b30e6c579a56a81d。旧真实 Codex 0.173.0 原件来自 ASAR 7129f7c20bdd0a3f9922dac96c49034e44618b903985a9a0a223035cd8207493 对应驱动。两份冻结源码的 Codex 驱动逐字相同，2efea921 的宿主名单及业务授权未在旧回合中执行。这一轮只核与整理原件。

## 可复用原件

- 合成项目基线 744a6c9660214f6060905c23a4aa0c7d001a1fe7，真实原生候选 28349893eb86baa1320c9416c3a2696bdf4e1905，tree 722646450d3dc754dd5e86bf228fa0436afa4658，获准路径 behavior.sh 与 owned.txt。原宿主只读核四个新对象和确切父，随后保持同 SHA 完成了合成登记。旧 project、checkout、writer.git 只读留存。新夹具用原 fixture.py 的合成字节、固定 Git 身份及批准对象传递来重建登记，不复用旧 linked 中的绝对指针。[原件](/private/tmp/willyou-a027-private-native.hfRDSD4Q/manifest.json)
- 六条原生结果的摘要已按原 manifest 核对。索引 4 的 commit-tree 和索引 5 的 update-ref + rev-parse 均完整输出同一候选 SHA 加 LF。原生事件 payload.command 的摘要与 peer 原脚本摘要不同。旧 RED／GREEN／add 的原 aggregatedOutput 为 null，尚不满足当前 M14 的完整原正文条件。新合成试验让固定行为脚本先输出有界的一行结果并保留实际退出码，可同时核完整正文。[当前适配](/private/tmp/willyou-a027-submit-material.rsDXCCoj/candidate-material.json)
- 原 nativeItemId、声明的输出 SHA 和原生会话 ID 不能填入 gitCandidate.operationRef。独立 CLI 例未建立产品 Work、Task、Run、Attempt 和 agent_items UUID。移动新工作树后，旧回执中的 cwd 摘要也无法匹配该实际位置。

## 正式调用顺序

1. 用 missing-output-supplement-regression.test.ts 的 BotPreparationService、BotLaunchService、BotAdmissionService 和 AgentTaskService 夹具建立确认、冻结并接受的一票实现。用 delegation-service.test.ts:811 的真实 delegateManaged 形态从私有负责人把同登记项目的批准根和基线交给另一个实际作者 Task，保留 agent_delegations 与 agent_delegation_attempts。Git 作者直接用登记的 linked checkout。作者须具备独立已核资格并受当前白名单约束。
2. 在同一正式 Work 的真实 Codex 固定合成回合执行原命令。AgentRunService 以已确认的 native thread 和 turn 将原事件送入 TimelineProjector。对应 agent_items.native_key 必须保留 binding、generation、host turn ID 和 native item ID。M14EvidenceAuthority 同时检查同一 WorkRun、成员版本、实际 M14 委派回合、Task、agentRun、turn、binding 和 generation。通过作者名单中的 wy_work_operation_receipts 取得 m14-item:<UUID>，以原命令和输出摘要选择确切 commit-tree 或核出同一 SHA 的私有 ref 更新证据。
3. 在提交前，把作者真候选经正式宿主转送至实际 M14 登记分支，按原 base 做 CAS，保留原作者 SHA。Git 成果 gate 要求 workspaceId 指向登记好的普通 ready git_worktree，同原共同库，真实 HEAD 是候选，输入 Git 已满足，路径范围精确，工作树及 index 干净且无在途操作。BotArtifactService.proof 在事务外及事务内各调用一次，应保持只读。实际 Git 转送放在可核原键、可恢复的正式宿主动作为宜。
4. 同一真实回合保持 started。先调用 wy_work_context，接着 wy_work_input 逐页读完所有 required 引用，再直接调用 wy_work_submit_artifact。每次负例或原键重放都需重新完成读取周期。提交包含当前 attemptId、原 clientRequestId、冻结 outputKey、implementation 的五段 baseline, changes, selftest, issues, limits，以及 gitCandidate 的 workspaceId、commitSha 和 operationRef。通用接口目前 operationRef 可选，该夹具显式带同一原实际命令证据。
5. 正向核唯一版本及 exact Work、作者成员、Task/Run/turn、原生身份、候选和 nativeCommand。原键原请求返回同版，已有原键不接受改意图。错候选 SHA、旧代原操作或异 Attempt 都需验证零新增。M14 现有命令观察的 snapshotAuthority 和 softwareVerdict 仍为 not-established，任何成功命令本身不能证明候选归因或专业判定。

## 已有回归与缺项

plan-service.test.ts:1543 已有真实物理 Git、实际 SQLite 与受控原生事件。它直接调用 BotArtifactService.submit，适用于验证产品成果存储／原项核验，不能代表真实宿主工具桥。missing-output-supplement-regression.test.ts:233,286–308 有实际 HostTools、读取门及受控运行夹具，是接正式作者后最短组合点。2efea921 的 NativeDocumentWorkRuntime.taskContract 明确拒绝 implementation，正式作者还没有可直接完成同一链的业务入口。正式验收还需实际权限启用、第二执行器和用例其余原步骤。
