# DEV-05B 私有 / 团队记忆持久化、共享决策与读取约束

2026-12-07，macOS arm64，e62c1a7f1 + [94 源路径及19 原角色资产](staged-source-files.json)，[可恢复 patch](DEV05B-source.patch.txt) · [完整报告/归档哈希](archive-manifest.json)。R1.0/T2.0/A2.0/B0.12。

0050 真实 SQLite/文件管理，私有与团队分别独立 owner/项目且与角色、Work 内容物理根分离；记忆精确版本、来源、显式停止使用与历史、旧版 CAS、原键及共享建议的明确决策和同事务发布。普通用户编辑属于可信主界面 IPC，原生工作仅使用实际绑定、许可与当前精确版本；不向其他成员公开私人记忆/待审内容，不以摘要授予权限。发现明显凭据拒绝；自动提炼和普通经验负责人发布须实际可信成果与非敏感分类证明，未接正式供应器时保守拒绝。正向 native actor/已验经验/负责人自动发布测试明确为合成 authority，非真实专业工作或实际 OS/native ACL；主界面与正式端到端验收后续补。

| 运行 | 结果 |
| --- | --- |
| 前置 | [86/86](initial/vitest.json)，不重复计 |
| Agent A | [222/222](A/result.json) |
| Agent B | [122/122](B/result.json) |
| 本地合成 SMTP 迁移 | [2/2 selected](mail-migration/result.json)，130 filter 未执行 |
| 类型 | [node](typecheck/node.exit) / [web](typecheck/web.exit) 0 |

共 **346 通过，0 失败，0 选中跳过**；A/B 已释放资源。实际 5 新测试覆盖持久化/所有者/跨项目、CAS 历史/停止、共享建议及决策、明确授权入口/拒绝凭据、0050 回放与实际 SQL 约束。未将此结果算完整 A2.0 通过。
