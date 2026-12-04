# M18-T02-BOT — 真实现有 M14 host/driver 与 Bot 候选语义

用户授权针对性技研，冻结 M17/M18 当前文档；隔离原生进程及私有 HOME/cwd/SQLite。使用 HEAD 0fb65a2cd 的实际 AgentStore、AgentRunService、CodexAppServerInstance、实际 43 SQL 迁移、MacProcessIdentityReader（源文件 2038 个哈希）；真实已配置原生模型。仅普通合成文档，不运行生产 Bot/M17、无日常用户数据/外部业务写操作。模型凭据来自此前配置的环境，仅进程内传递，不归档其值。

- 离线预检两次真实 DB 及私有 task 范围成功（零模型），保留脚本。
- live-001：实际 8 个 native completed turn，四实际独立线程/各自 HOME 与合成身份；M14 DB 中八完成回合及一个撤销导致的已接受但未实际派发项。13/14 候选观察通过：草案首次返回说明性 scope 文本而非稳定项目 ID，严格 schema 拒绝；其余真实澄清、普通问答、临时委派建议、标准流程建议、独立 M14 委派 Worker、第二 Bot 的真实自己记忆读取且不声称 A 私有记忆、A fresh 新线程重新读取同一持久 Home、撤权回调阻止派发、文件完整性通过。此处 Vitest runner 只表示夹具完成，不能覆盖逐项失败，实际 checks.json 保留。
- live-002：修正 Skill 的 scope 字段合同（精确 approvedProject 字符串），只跑草案一个新独立原生回合，实际 ID/绑定/禁用自动触发/待确认全部符合。初次失败不删除。两次合计 9 个实际完成回合、5 个独立原生启动且精确 stopped；每次使用实际 SKILL.md、SOUL.md、MEMORY.md、工作流目录文件。36 条实际原生只读 cat 命令（32+4），18 条 usage 通知，不是实际供应方账单。标识未在 prompt 中提供，输出与自身 fixture 严格比对。
- 三路分流的候选判定由普通用户语句触发而非 prompt 指定 mode；临时委派由宿主固定允许的合成任务创建实际 M14 child/parent、不同 Native Id，用 delegation source；模型不能自行启动任意任务。标准流程只生成建议，不直接派发，另见协调者共享启动桥接证据。
- Home 路径/身份及 Skill 选择由候选宿主配置，真实独立线程/加载证明可行，不证明任意文件的 OS 级隔离、正式 Bot ACL、生产 M13 Registry 接线或真实用户审批。fresh context 重新加载文件不是原生 resume，Project/Grant 为合成。
- result.json、实际 M14 数据与 native 帧以 verify-bot-native.py 离线重核，零额外模型。凭据扫描与冻结源码哈希见 secret-audit.json，清理证据见各 attempt cleanup。正式通过数 0；非真实 App/正式 M17/M18。
