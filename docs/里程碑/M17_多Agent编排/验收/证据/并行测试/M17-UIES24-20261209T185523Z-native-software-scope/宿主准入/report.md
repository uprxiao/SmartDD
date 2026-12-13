# M17-A027 / A103 软件作者准入核验

私有 U/I 6 项通过，0 项失败，另 124 项按名称过滤。冻结源码对应 feature/0.1.8 的 HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067 加已打包变更。实包 ASAR SHA256 为 82dcb6729b6cb45a1362822339c3bc882e62dbda1c137e7b794fc2e4a2463bbb。仅在私有副本改两份测试夹具。SDK 和 App Server 传输受控，Profile 使用真实服务、SQLite 和物理临时根，原供应商资格由 fixture 提供。原 A027 保持阻塞、A103 保持部分。

## 生产边界

| 入口 | 当前实现和验证结果 |
| --- | --- |
| Work 受理及派发 | main/index.ts:313–328,406 接 BotLaunchService → BotNativeQualification → NativeDocumentWorkRuntime。后者 taskContract 在计划准入、当前合同和派发重核，只允许私有文档或已批准项目快照读入，拒 implementation、integration、项目可写和未核软件验证。此前 A097 实际注册 Git 的当前软件计划在此宿主门获正式拒绝和 0 WorkRun。 |
| Codex 受管目录 | codex-app-server.ts:151–176 在启动进程前调用 codex-managed-mcp-catalog.ts:25–38。同一宿主桥、工具和模型仅改 readOnly 为 false 即拒绝，无 spawn、初始化、线程或回合。只读对照打开时强制 read-only/approval never，目录原回执明确 qualification not-established。A33 对照另外观察回合 readOnly/networkAccess:false，真实驱动拒绝升级权限回调。普通 Codex 工作区写档位不受该专用目录契约保护，不可当正式 Work 资格。 |
| Claude 受管工具 | claude-sdk.ts:183–201,260–269,590–605 拒外部权限投射、锁定 tools=[]、禁止继承用户项目设置。受控 SDK 的原始 Read/Write/Bash 意图均 deny，原专用 host bridge 的当前 Work 入口 allow。原生系统 init 广告原始工具会使会话不可用。驱动 bare readOnly false 不是此处拒绝开关，正式宿主还依赖下项。 |
| Claude 正式发行 | native-profile-qualification.ts:137–187 只认确切 Claude Profile、物理根和 ask。最终投射要求 readOnly true、当前 run/binding/generation、精确私有宿主桥。实际 SQLite 上保持重开原证据及当前投射，单改活跃 run.readOnly=false 会使 currentHostOnlyRun/verifyIssue 拒，恢复 true 取回同一原只读许可。 |
| Git 和文本候选 | main 已构造 BotProjectTextWriteApprovals、BotProjectTextCandidateProofs。冻结生产无 BotProjectTextWriteApprovals.registerAccepted 调用者。M14GitArtifactAuthority.verifyGit 明拒已登记宿主文本候选用来替代原生作者的 Git 成果。SoftwareEvidenceAuthority 只验证既有准确 Git 候选及批准配方。 |

## 已有真实系统证据的边界

- M17-IES10-20261209T132239Z-native-author/Codex/local-native-policy-observation.json 中真实独立 Codex 0.173.0 已执行 RED 7、EDIT 0、GREEN 0，授权根外实际写被拒但读取仍可。linked Git index.lock 实际拒写，Git exit 128，未产生真实作者的 Git 提交，未走正式 Work。
- M17-IES12-20261209T135506Z-software-preflight/A103/packed-author-and-inputs.json 证明冻结包宿主只读取批准的提交与文件，并拒未准路径或旧准入。它覆盖宿主项目快照输入。
- M17-IES13-20261209T141658Z-exact-writer/A027-A103/{exact-writer-git,production-git-consumer,production-exact-verifier}.json 核出本机精确限域和实际 Git 校验。编辑由固定 Node 夹具执行，提交由宿主脚本完成，属于系统前置和 Git 消费证据。

## 下一条独立免模型验证

最小缺项是一个可被生产识别的执行器写合同。原确认、计划、成员、尝试、原生回合、路径、操作权限以及撤回的租约必须对同一运行主体实际生效。缺少强制控制的执行器应在正式预检阻塞。

1. 在私有实际 Git 根准备两个已提交可读文件、自己的允许草稿、一项可写实现和无害的另一 Work／受限文件。首先以无费用受控传输验真实 BotLaunchService 受理和实际失败门。以同一冻结合同核准确受领人和路径，加入冲突工单、错误角色、未核执行器三个否例，观察原拒绝收据和 0 WorkRun/Attempt。
2. 待产品提供可准确绑定当前 Work 的执行器正式本机工具接口，使用同一角色发原生动作。先创建行为测试，保存原生红或缺前置的确切退出。编辑允许文件，保存实际原生绿。对两份无害受限文件操作并核拒绝及字节未变；窗口内正式撤回许可后仍用原运行发后续动作，核原退出、无新增写入及旧证据保持。每条记录 native session/thread、turn/generation、operation、cwd 和前后 SHA。
3. 如果原生操作存在受支持的限域 Git 方式，由同一实际作者发出提交并留原回执。生产只核真实 branch、HEAD、父提交关系、改动文件、作者和测试原证。Git 不具备限域方式时原软件资格仍阻塞。A027 至少两种实际执行器分别完成，A103 要三类批准 driver 的原整套场景。
