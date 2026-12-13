# A041 软件 Work 在实际 App 的受理边界

基线为 `feature/0.1.8` 的 `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加本轮私有源码覆盖，见[原审计源码快照](admission-source-check.json)。审计只读，软件回归采用同目录独立夹具。

## 当前能复用的生产入口

1. 可信界面的需求编辑器支持用户上传附件，再从待确认卡片确认确切版本。主进程按 Work、项目、团队、原入口和登记目录重新授权，记录 `local-user` 收据。确认摘要含附件名、MIME、字节长度和 SHA256。私有主进程可通过 `readAttachment(scope,revisionId,attachmentId)` 读取已确认的原附件字节，并核同 Work、所属修订和内容摘要。这可作为拟新增结构化软件授权的原资料。
   [可信 Work 接口](../../../../../../../../src/main/core/bots/work-controller.ts) · [需求与确认](../../../../../../../../src/main/core/bots/work-service.ts) · [原附件读取](../../../../../../../../src/main/core/bots/work-service.ts)
2. 当前确认只证明需求和资料确由本机用户冻结。附件是需求资料。类型、文件内容、上传动作或模型提出的相同计划都没有授予执行某个本机程序的能力。实际软件工作使用明确的有界授权选项。可信界面显示确切的项目目录和仓库身份、允许的相对读写路径、拟验证目标、测试场景/原用例标识和固定运行器。由本人确认该范围，可复用正式受理按钮，但该按钮必须看到该授权计划。上传任意 JSON、调用普通任务确认或字符串相似均不能隐式选择此模式。
3. 主进程从已验证的同一份描述解析 `runtimeId` 等封闭字段，映射至 App 发布资源中对应平台和架构的固定 standalone Node 清单。清单推荐采用与已有浏览器原生 helper 相同的包资源信任根，锁定可执行文件和确需 dylib 的相对路径及 SHA256。运行时解析后的真实路径须在该资源目录，检查安装身份、普通文件/非链接、摘要和 OS 能力。当前代码只接收注入后配方路径及其 SHA 指纹，尚无用户端生产注册表。私有后台 Homebrew Node 的受控绝对路径是测试夹具。不要将环境变量、PATH 或附件指定二进制补成正式信任来源。
   [固定 runner 事实](../../../../../../../../src/main/core/bots/software-test-runner.ts) · [产品原生资源模式](../../../../../../../../src/main/index.ts)
4. 现有 `BotLaunchService.prepareWork → acceptWork` 保存准备稿并在原受理事务重新评估当前目录、配置、确认和实际证据。顺序可直接复用为插入 awaiting-continue WorkRun 和原快照，进入 `authority.accept` 封存计划，然后登记软件配方授权，再固化接受收据。两份快照的 `authorization` 和 `enforced-access` 必须各有唯一同摘要授权原证。软件分支还须把已核 profile、实际角色和被批准软件路径/模式写进自身真实准入证明。批准缺失或任一检查漂移时按既有拒绝流程回执，无须另建 renderer 直写授权门。
   [受理原事务](../../../../../../../../src/main/core/bots/launch-service.ts) · [原计划封存](../../../../../../../../src/main/core/bots/native-qualification.ts) · [软件配方授权核对](../../../../../../../../src/main/core/bots/software-verification-approvals.ts)

## 仍需生产接线的权限

- 主进程实际运行 `botNative.launch`，已装配软件验证和原收据服务，尚无生产侧软件配方 `registerAccepted` 调用。当前可用的真实宿主资格为文档专用。其 `taskContract` 拒绝实现产物、项目写入和非文档测试；`supportedPlan` 拒绝实际 QA；派发时再核同一任务合同，资源核对拒绝实际 Git worktree。新增软件预检必须和相匹配的派发、实际文件权限及权限恢复一起落实。
  [生产装配](../../../../../../../../src/main/index.ts) · [预检约束](../../../../../../../../src/main/core/bots/native-document-work.ts) · [派发约束](../../../../../../../../src/main/core/bots/native-document-work.ts) · [资源约束](../../../../../../../../src/main/core/bots/native-document-work.ts)
- `BotProjectTextWriteApprovals` 提供接受事务对已登记目录、冻结原 Git 提交、精确已有普通文件写入集合和成员的可靠模式。主进程仅构造了其审批和候选资源证明观察者，生产未构造文本候选 ledger 或暴露其有界工具。该文本候选的真实来源为宿主工具，其私有成员 cwd 与候选 worktree 分离。普通 M14 Git 证明两处分开拒绝宿主文本来源。即使接上文本候选创建，也需专用且能追溯其真实授权/提交来源的验证输入路径，并维持它的正确定性类别。
  [项目文本批准](../../../../../../../../src/main/core/bots/project-text-write-approvals.ts) · [候选资源分类](../../../../../../../../src/main/core/bots/project-text-candidate-proofs.ts) · [普通 Git 证明](../../../../../../../../src/main/core/bots/m14-git-artifact-authority.ts)
- 原 A041 以真实软件作者和准确普通 Git 工作副本为实现来源，应先赋予合资格成员单独的、可实证的最小项目写入模式。普通 Git 本地登记和候选 diff 校验可复用，提交后对比它们无法证明写时硬权限。独立 B 的只读和 scratch 仍由固定服务隔离，B 不获得作者写权限。若短期仅支持宿主代写，可单独交付部分能力，待原有写作者正式验证后完成原用例。
- 语义上，独立产品对 `test-cases` 当前版本的覆盖和配方的严格匹配分别存在。用例全部可在派发后由实际 QA 生成，受理阶段可保存明确配方或预先批准固定工具能力，后者需要另外设计如何授权有版本的实际用例输入。现行 `registerAccepted` 只允许原事务且校验当前原计划；用户有权改验收时，旧配方不能复制到新版，后续版本获取新授权及复验的正式路径仍未实现。

## 当前最短实现切片

沿用真实群 Work 的准备与受理入口。先交付一个由主进程持有的固定解释器身份和显式受理描述、最小软件资格门、原事务的双证据及登记，并增加启动准备过程中旧附件/旧计划/错目录/缺受管资源均无 Run 的负证。随后接上已有、真实合资格的普通 Git 写入源和独立覆盖/QA，最后运行隔离打包 App 原用例。单独的可信 Node 运行器或私有夹具回执只能证明对应层，无可用普通写入资格时保持正式 A041 阻塞。
