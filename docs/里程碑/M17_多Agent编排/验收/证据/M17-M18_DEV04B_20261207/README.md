# DEV-04B 公共角色上下文、真实 Driver 接点与宿主动作边界

2026-12-07，macOS arm64，e62c1a7f1 + [85 个精确源路径](staged-source-files.json)，[可恢复 patch](DEV04B-source.patch.txt)，[归档哈希](archive-manifest.json)，R1.0/T2.0/A2.0/B0.12。

- 共同 M14 契约和实际 Driver 代码接入：Codex 保留原 developer 规则并附冻结角色（读取失败不退历史）、Claude 保留 preset append（SDK 选项提交不等于原生确认）、ACP 按真实初始化宣称的能力向 new/resume 送静态正文。只提供冻结正文和固定入口，动态合同不进入 system append，不触发压缩、不造 epoch；普通未受管执行保持原路径。
- 实际 AgentStore 元数据记录原角色/绑定/送达状态、当前只读输入逐页和动作前收据；每个动作核当前实际授权、合同/输入摘要、绑定/代际/turn，旧/不全数据不放行。受管工具走原 M13 broker+M14 身份；普通委派、权限切换、普通应用工具与历史注入旁路拒绝。原派发 intent 后才允许本次受控实际 M14 初次委派；子任务实际原收据、角色绑定和调度前状态共同入库。独立 worktree 先核实际 cwd；同原子任务返工、私有文档启动、真实权限/方法证明和费用/收尾权威供应仍需完成接线，未证继续受阻。未把协议接收标为自动压缩保续或硬 ACL。
- 正式生产尚无完整、可用的具体原生能力证明供应器，不会创建伪造或绕过准入的 Run。实际配置/提供商、完整 Skill 版本与访问权限、同轮自然自动压缩和安全实际行为仍是未验前置。普通应用入口先保护受管角色；必要受准应用能力后续按精确契约接入。

| 实际执行 | 结果 |
| --- | --- |
| 新增预检 | [13/13](initial/vitest.json)，其余145 filter 未执行，不重复计 |
| Agent A | [440 通过 / 445 选中](A/result.json)，0失败；原 M14 P3 显式时钟 skip 1、真实 Agy 环境未开启 skip 4 |
| Agent B | [122/122](B/result.json)，0失败，9文件含 ApplicationToolService 与 AgentBusinessTools |
| 类型检查 | [node](typecheck/node.exit)、[web](typecheck/web.exit) 均 0 |

合计 **562 通过、0 失败、5 原环境跳过**。新 13 包含公共上下文 SQLite 5、实际 Bot 配置来源 1、AgentRun scripted 2、Codex fake 协议2、Claude SDK synthetic 1、ACP stdio 本机夹具2。第四替身 Driver 证共同结构，非真实第四品牌。全部是本次独立 U/I 定向测试，**不充实际 Native/provider 或正式 A2.0 整体层级通过**；两执行者已退出。源校验与实际结果一致。
