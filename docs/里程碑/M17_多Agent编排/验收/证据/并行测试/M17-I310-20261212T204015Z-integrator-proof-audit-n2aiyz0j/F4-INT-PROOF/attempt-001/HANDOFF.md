# I310 · A045 专属集成的宿主证明与同版独审

拟议方案可覆盖 I303 的普通 Bug gate 缺口。现有规则已允许已验证原生作者版本，在分类仍为 unknown 时用本版本实际完整的独立代码审满足保守门槛。专属集成版本按同样的门槛走可信宿主快进证明和自身独立审核，分类仍是 unknown。原普通 Bug 默认 OFF 的 NOT_REQUIRED 条件及已知失败仍按原规则核验。

## 保守实现边界

- 保持现有原生作者分支及全部独审条件。只有当前实现产物是计划指定的专属 integration output，且原冻结团队为该实际 I 明确绑定具体独立审核成员，才验证专属证明。
- 在质量门接入只读既有事实。复用原意图、原应用、相同 Work/Run/Attempt 的 scope、原输入摘要和 Git 候选验证。核 git-integration-intent、git-integration-applied 与实际封存发布顺序。同一操作号和原确认计划、I 的原 Task/Run/Turn/binding/generation、原角色修订、最终输入及原终态相符。跨 Work、旧版、重复或无记录继续待核。
- 关联原应用 checkout/repo/common/gitDir 的设备、inode。匹配登记分支、base/head、原快进的 CAS reflog 和当前封存提交/收据摘要。要求 base 与 head 不同并有真实可读的准确差异，因为 GitWorkspaces 可返回 before==after 的正常无动作收据。原物理根被替换、记录丢失、分支移动、Git 状态不安全或原完成未知时不能使用这条路径。
- verifyPublication 是真实活动 actor 发布入口。读侧使用已经持久化的 source 与签发/物理记录再次核验。现有 observeIntegration 只读核准确快进和原操作 reflog。可组合 historicalSource 核当前封存对象与身份，以及 integrationCandidate 核当前原输入的版本、覆盖与 scope。核验位置应保留原受理、刊发与事件映射，防止依赖自己的最终门。历史归档的原成功回执保留。归档后检查物理权限时沿原清理合同消费原记录。
- 仍要求 member-review 当前 release 的实际独立代码证据。用当前版本读取完整差异和软件报告，提交独立报告、工程及业务两维实际证据，审核尝试安全终态后才放行。保留旧失败限定。QA、作者自测、旧版或上游同 SHA 审核均不能供应当前 gate，要求 artifactId/versionId/digest 对应当前 integration release。其他有条件质量门独立按原事实运行。

## 真实路径可达性

建议在第一个新确认方案中配置 I→实际 B2，并新增 review-release。B2 可沿用已安全释放的项目 B 或另选已核独立成员，与 I 及 QA 分离。保持原 A→B 审核。I 由实际负责人 L 委派，满足 Host 自动 reviewOrigin 所需的来源。review-release 直接依赖 integrate，消费其 release，使用当前私有只读权限和 review-evidence 输出。

- 集成角色可运行原正式 integrate-git 和获准软件自验，原生会话使用专属 host-only 许可。代码审核要求原集成 baseNode 已自验、安全收尾、结果被准确消费和当前差异非空。dependencyReady 允许绑定在当前产物的审核领取待审集成节点。codeReviewDimensions 也只核独立前置 baseNode。此顺序无循环。
- QA 等待独立用例的产品覆盖，并把 review-release 加入明确前置。冻结测试规则增加 waitForKinds 的 coverage 和 review。同目标 QA 已有 sameTargetCheck 处理，可进入随后两次 actual-test。沿用 I303 的两个冻结维度各自执行全套 AC。字面延期的 final-integration-test 私有准入冲突仍存在，本方案属于原 A045 非延期路线。
- A045 正式仍需当前修复包真实角色资格、正常启动和软件业务证据。记录作者 transport 完成、B 待审时，真实原 L 的提前申请和宿主拒绝。同键请求在原 L 同一实际回合、未结束且相同 summary 和事实内重试。如果作用后上下文变化，经真实入口重新读取当前合同及全部原结果分片，再用相同 key。终态后新的实际回合可能先被状态或来源拒绝，该结果不能替代同键正证。
- I294 的数据接收、完整分片、消费、通知和关账核法可复用。现有脚本固定三位文档成员 A/B/D，软件路线须按实际冻结计划检查全部真实角色与结果。历史已知失败/未知保留原键，并独立取证物理退出、目录队列和原生排空。

## 回归落点

- A74 的 plan-service.test.ts 中 A041/A085 原作者报告测试已有「审核已提交仍阻塞 → 真终态后 unknown/PASS → 撤权回到 BLOCKED」序列。专属 Git 等价来源和负例可复用该断言。
- IS230／S234 归档包含生产专属 Git 快进、同键复核、实际 CAS 和版本谱系，以及原项目 dirty 保持的真实 I/S。可复用其原测试夹具和系统观察命令。IS222 实包软件自验故障保留为原失败，未完成步骤仍待实包。
- 冻结 I303 末项已实测当前集成版本，即便 Q 受控 PASS，还是被现有普通 Bug gate 阻塞。本轮核对其证据哈希，并新增 plan-adjustment.shape-only.json 说明需要加入的精确前置和合同。该新图待生产验证与真实计划。重验命令为 /usr/bin/python3 /private/tmp/willyou-integrator-proof-audit.n2aiyz0j/audit.py --check。
