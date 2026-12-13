# M17-A028 · 真实 Git 工作树与结构化提交

正式合同见 `docs/里程碑/M17_多Agent编排/验收/测试用例.md:77`。基线为 `feature/0.1.8` 的 `8acea80a7f27a85499dd20c9b18f88c815c0c067`，加上一轮冻结、同当前暂存区逐字节对应的四个 A005/A011 源文件。两个独立本机集成场景最终 2/2 通过，0 失败、0 跳过。正式 A028 新增通过 0。

| 原步骤 | 新证据 |
| --- | --- |
| 原轮只返回自然语言和 JSON | 私有真实 Git 工作树留下一项授权路径的未提交改动。受控 M14 子回合正常终结，末尾声称交付、测试通过并附 SHA。通过生产 `M14ResultAuthority` 核同原通知、Task/Attempt/Run/Turn 和完整原回复摘要，伪造 artifact consumer 被拒。没有结构化产物、质量门 BLOCKED。生产 `GitWorkspaces.finalize` 拒普通宿主替受管作者提交；原私有脏文件、index、HEAD、提交证明和业务账均保持。 |
| 错 HEAD、未提交、无正确工作树、缺 Git proof | 独立原活动实现尝试使用真实生产 `GitWorkspaces.create` 登记物理树。以实际旧提交、当前 HEAD 带未提交字节、另一实际注册任务工作树、缺 Git 结构四个输入经过生产 `BotArtifactService.submit`；逐项实际拒绝，结果账与原项目字节保持。 |
| 生产提交前后重核 | 原工作树与待封存 SHA 首次核证通过并真正完成 `BotContentStore.prepare`。随即在测试专有 seam 以同一个登记分支进行真实快进，新 SHA 的 Git tree 字节完全相同、工作树仍干净。生产提交事务中的第二次检查拒绝旧 SHA，0 artifact、版本、提交事件、已登记内容对象；原 staging 操作标为 aborted 且暂存对象实际移除。 |
| 合法当前提交进入待验证 | 在同一个仍活动的第二场景尝试，用刚才尚未落账的原请求键提交当前确切新 SHA。生产保存唯一结构化产物、Git 内容与现行角色/任务/回合绑定。相同键和输入查得同一回执，改用旧 SHA 异意图被拒。队列仍缺独立复核和可信软件验证，没有业务 PASS 或交付。 |

原 `plan-service.test.ts` 层曾直接调用生产 Git authority 检验错 HEAD／脏树，也有 A039 的未结束操作提交。这次追加真实软件成果服务、事务的第二次物理检查与已结束但未提交软件的回执/工作树联合证据，未重复 A038 原发行时检查。DEV100 的真 App 补证属于限定私有文档；DEV103 的原命令捕获与软件测试评估不发出软件权限。当前 `HostTools` 的 `wy_work_submit_artifact` 走受管 effect，实际 `NativeDocumentWorkRuntime` 核准计划仍拒软件实现，`missingOutputPrior` 只允许私有文档合同。测试仅使用受控 M14 终态和调用资格，与生产 Git 服务及 SQLite 行分开取证。真实适用软件角色、实际原生操作、同一已正常结束的软件任务原权限补证、可信作者测试、实包 E 尚未运行。

相关生产入口为 `src/main/core/bots/artifact-service.ts:38`、`m14-git-artifact-authority.ts:33`、`native-document-work.ts:85` 与 `:311`、`host-tools.ts:231`、`src/main/core/agent/git-workspaces.ts:89`。原历史见阶段证据 `M17-M18_DEV100_20261209/README.md`、`M17-M18_DEV103_20261209/README.md`。首轮的一条夹具失败是 M14 通知状态枚举写为 completed，正确的运输状态是 delivered，两者均不构成业务 Work 已交付。首轮出版事务场景已通过，原件另存。
