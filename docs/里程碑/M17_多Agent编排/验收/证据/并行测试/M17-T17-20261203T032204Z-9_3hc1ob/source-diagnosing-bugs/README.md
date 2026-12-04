# R14 独立清单勘漏：Matt diagnosing-bugs 条件方法

本组是 R15 条件工程方法的补充来源证据，不修改 R14 已冻结 source-contract / source-public-crosscheck 两组清单或其历史论断。此前原 28 包库存包含 13 核心、10 条件、5 参考但遗漏 diagnosing-bugs；本次只补这一个条件候选，不默认安装或启用，不增 M17 非普通功能场景，不运行第三方内容或扩大权限。

## 真实完整包来源

本地 Matt Pocock repo 实际 clean HEAD fe3b143d813e0d9f0b22531e4e4c5f239745d643，明确路径 skills/engineering/diagnosing-bugs，真实完整包 3 文件：SKILL.md、agents/openai.yaml、scripts/hitl-loop.template.sh。frontmatter、metadata、每文件 SHA256、canonical Git blob SHA1、字节长度/执行位在 bounded-plan.json。源没有 disable-model-invocation:true 或 allow_implicit_invocation:false 约束，**WillYou 宿主仍必须定义条件调用与明确冻结选用，原生可见不是授权**。

实际只读从 https://github.com/mattpocock/skills.git 获取一次 exact SHA shallow blobless commit/tree（exit 0），实际 commit、Git canonical root tree 2bada6442aa71ae1a1b0435911df1eff8c58046d 重新核验。实际树中上述 3 包文件及根 MIT LICENSE 的 4 个精确公开 raw blob OID 一次 stdin fetch（exit 0），完整 4/4 路径、actual raw cat-file bytes SHA256、canonical OID、mode 均同本地；实际唯一 blob 4，1 commit/101 tree/4 blob，无额外/遗漏 blob、ref、包路径或字节差；根许可与此前 R11 一致，无额外许可路径。

网络仅使用已知公开来源及现有无认证 loopback proxy，隔离 bare repo 与 HOME、禁系统/全局 Git config、credential helper、交互认证/redirect/file protocol；无用户凭据读取、无 checkout、无外部写、无第三方执行/安装、无模型调用。未复制第三方正文；只保存 metadata 和确切真实命令/原始对象摘要。此次两段获取通过，过去 R10 公共网络超时原记录仍保留；不无限重试。

## 条件适配及普通功能缺陷边界

源审查 37 个真实 SKILL.md line anchors。只保留工程方法，宿主在显式授权的普通功能问题/性能回归返工时选用，不自动加 DAG/Ticket、不触发网络，不用来进行安全漏洞复现或攻击。

- 源 18–66：在真实行为边界先取得可判定失败信号；区分用户所述问题、环境故障、未知或夹具错误。复现不可安全获得时给出阻塞事实，不臆测、不盲试、不扩大工具/权限。
- 源 68–86：同一普通功能症状的最小场景、真实红色证据，不把附近错误当根因。
- 源 88–112：有据可证伪的候选根因和单变量验证；只许已确认范围内本地隔离的验证，不继承原文任意 trace/capture/production instrumentation/fuzz/压力/外部调试处置。
- 源 114–138：真实观察接口上的 red→green 及原始场景复验；没有合适测试 seam 要保留限制/返工建议；清除本组临时观测和 fixture，证据持续存在。
- 源 12–16 和 shell attachment：附件仅核验原始公开 bytes，不执行。该原始 HITL 模板会收集并打印人输入，不能把它当凭据收集、用户自动化任务或宿主控制授权。若需本人步骤，使用真实宿主 gate，只有实际必要动作，记录经清理的可公开观察而非密码、Token、验证码。
- 与 PStack principle-fix-root-causes / 已批 TDD 和独立验证结合：候选 DiagnosticEvidence + ReworkProposal 明确当前 spec/Ticket/产物版本、实际症状/cmd/receipt、已证根因或 unresolved、批准 scope 和独立复验；宿主独占状态推进、版本失效、限定尝试，不允许 Worker 自评通过、改用户主线、批准自身权限、修改默认策略。无第三方动态授权或生产 instrumentation。

详细结构在 conditional-contract.json；这只是额外条件方法来源及边界、不是正式派生 Skill/产品默认选择。结合 R11、R14 source-public-crosscheck，若产品沿用整个候选集合且确认此项条件方法，之前 25 个有公共来源的运行候选加本次 1 个，共 26 个独立公共源码证明的核心/条件候选；实际选择、安装、兼容性、法律和运行验收另行判断。

## 离线复验及清理

compare-001 是实际公开获取＋原始字节比对；compare-002 禁网络仅复用同一真实取得对象离线比对，除获取回执外完全一致。verify-001/002 两次保存回执重新关联 byte SHA/OID/path/mode/源 anchor 相同字节；replay-offline.sh 实测通过。初次 fetch 的确切 PIDs 全部已消失，比对进程已 join；本组私有 bare objects / HOME 删除，代理实际值未归档。两个原冻结组 manifests 复验而不改。整个组证据仅适用源/适配条件，不等同执行原 Skill 或 M17/M18 产品验收。
