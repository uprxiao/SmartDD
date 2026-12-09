# D13 — Orca/T3 本地固定源码：私有记忆、共享知识与执行会话分离

## 范围、版本及实证边界

- Orca 本轮本地 clean HEAD **3a8b411f4d40a1e4d3922b70dd44461efd9f5b6e**；与旧 D06/T17 曾读的 1a23c997a27 不同，不能把新实现外推为旧版本事实。
- T3 Code 本轮本地 clean HEAD **31d95f850bd8f1dfb68676500606d44b923e4883**；实际源位及 SHA 见本目录。
- 仅查实际源码文件和公开产品结构（本地 Git），未运行/安装 Orca/T3、访问用户日常资料或任何模型/外部服务；下述候选试验只使用临时目录合成 notes/标识。不得把源码静态推论视为生产 E2E。

## 1. Orca 私有 Bot Home：实际代码与限制

| 代码位置（相对 Orca 根） | 实际实现 | WillYou 取舍 |
|---|---|---|
| `src/main/bots/bot-home.ts:139–245` | bot.folder 解析到 bots root；生成 AGENTS.md/CLAUDE.md/bot.json 由宿主管；SOUL.md、MEMORY.md 及 memory/ 目录首次 seed，仅缺失时创建；所有者字段 bot.id 检查。记忆索引逐条事实，详情进主题文件，禁止存密钥；删除通过专门操作。 | 存储以项目实例的稳定 ID、独立 Home/当前版本与准确 owner ledger 为主，不因模板名字重复或跨项目而共用。宿主可管理生成文件，但不能覆盖用户记忆。原代码对于无效/缺失 bot.json 的恢复有自身假设；WillYou 不凭猜测让未确认 owner 的已有目录变成当前 Bot。 |
| `bot-home-workspace.ts:9–35,50–61` | 用已保留的唯一 folder slug 创建 hidden project workspace，fill 失败清理新保留目录；已有目录不复用。 | 名称可改、目录不跟随名称；用户未确认归属的历史文件不能自动重建。父 Agent 的 DB+文件 journal/migration 专项另外证明事务与恢复。 |
| `bot-preamble.ts:124–141,154–169,189–237`；`bot-session-instructions.ts:31–73` | 根据 workspace key 匹配 bot，在对应 launchDirectory 读取 SOUL/MEMORY；限定索引行数，遗漏显式标注；SOUL、工具规则、MEMORY 结构化拼装而 MEMORY 明确是数据笔记，非命令。在非 Bot workspace 无 preamble。 | 以宿主确认的精确 Work/Run/Attempt+BotInstanceId 才读自己的 Home；身份/SOP 使用已确认实例配置/版本，不让笔记指令获取权限。启动前冻结版本/digest/选中资料，执行期间读 authority 新值。 |
| `bot-turn-context.ts:62–318`、`bot-turn-memory-update.ts:1–190` | 会话内记录已经送达的 Soul/Memory 指纹；运行前后识别变更，更新对话；主题内存有容量限制和省略提示；变化来源归因，避免混入非该轮写入。 | 后继 attempt/轮次仅在合法的更新边界加载新修订。运行中如需通知所见变更，带旧/新摘要和版本；不能自动替换运行冻结记录。会话的原生缓存可能仍含过期资料，权限仍以当前宿主为准。 |
| `bot-memory-record.ts`、`bot-memory-ops.ts:18–263`、`bot-memory-journal.ts`、`bot-memory-readd-guard.ts` | 私有记忆有事实行记录、来源/遗忘控制、并发变更检查与归档等细粒度操作模型；并非单纯把 chat transcript 全塞入 prompt。 | 记忆记录应持久可审计（事实来源、版本、状态、更新时间、适用范围），改动/忘记留历史；合并提议与实际提交分开；不把记忆当已验收成果或审核回执。 |
| `src/shared/bots/bot-record-schemas.ts:145–206` | Bot 身份 id、folder、folderWorkspaceId、agent、permissionMode、launch、skillProjects、长私有 Chat Session ID 均是独立结构化记录。 | 模板仅方法/角色/模型引用；项目实例含私有记忆与真实任务/会话映射。授权/审批由权威服务独立决定。 |

## 2. Orca 群语境 ≠ 团队长期共享知识

- `bot-controller.ts:207–218` 创建 group home 调用 `makeBotsHome`，默认 fill 空；group home 是独立隐藏工作区，并没有为群自动 seed 一套共享 SOUL/MEMORY.md（bot-home-workspace.ts:12–35）。
- `bot-group-membership.ts:20–70,294–323` 验证实际成员、每 bot 独立后台 native sessionId，群建失败关闭已开的精确成员会话。
- `bot-group-store-tables.ts:81–98` 用 SQLite 存 BotGroup、group messages、operation IDs、pending context、worker operation；`bot-group-store.ts:238–240` 把原帖与各 turn 自己的 pending context 保存至已收到 native admission。
- `bot-group-turn-reservation.ts:13–56` 为每目标成员构造其未见房间上下文；`src/shared/bots/bot-group.ts:145–193` 有历史序列化及上限；`bot-group-turn-body.ts:1–72` 说明房间上下文带来源，私有 Home transcript 分离，房间历史不是指令、审批或自己的输出。
- 因此 **共享的是群消息上下文、群身份、待发送的会话资料；我在本轮所核的具体路径未发现一个把全体 Bot 私有长期记忆自动合并到团队统一 MEMORY.md 的落地实现**。群目录的存在、消息表、名字中的 group/tidy-up 都不自动证明长期知识库。WillYou 的团队共享知识隐私/审批/版本需要独立建模，不能引用 Orca 源码直接宣称 “已经实现”。

## 3. T3 Code：实际 Thread/TaskFolder/上下文持久化

| 已核源码路径 | 准确可参考内容 |
|---|---|
| `apps/server/src/persistence/Migrations/004_ProviderSessionRuntime.ts:7–27`、`persistence/ProviderSessionRuntime.ts` | provider session runtime 由 thread_id 绑定 provider/adapter/status/resume_cursor/runtime payload，凭身份恢复而不是凭目录名猜测会话。 |
| `apps/server/src/persistence/Migrations/055_OrchestrationV2.ts:130–294` 与 `orchestration-v2/ProviderSessionManager.ts` | 将 app thread、provider session/thread/turn 身份、消息、plan、turn item、checkpoint、context handoff 分别持久化。有 typed identity 界限，可追溯具体 native 会话/attempt。 |
| `apps/server/src/workspace/TaskFolderStore.ts:12–52`、`workspace/TaskFolders.ts:1042–1054,1228–1235` | 保存 task folder 的 root/projectId/projectRoot/projectPath/worktree/repositories 等记录；真实路径考量，TaskFolder 所有权集中。借鉴其精准 Work→任务与专属工作目录映射，不把项目当前同名文件当旧版本。 |
| `apps/server/src/orchestration-v2/ContextHandoffService.ts:420–455`、`ThreadForkService.ts:88–161` | 上下文 transfer 记录 thread/targetRun/source providerThread/目标 provider、覆盖 run ordinal、摘要与省略项；fork 独立新 thread，native 续接和 portable 重建是不同过程。 |
| `apps/web/src/lib/threadContextAttachment.ts:6–23`、`packages/shared/src/threadTranscript.ts:4–15` | 用户显式导入其他 thread 以 environmentId+threadId+updatedAt 形成 JSONL 快照，原文顺序带来源且明确参考文档，不包含附件物理字节，也不是可执行指令；不代表共享持久记忆。 |

T3 这次具体业务源码和路径扫描中未发现 Orca 式 Bot/SOUL/MEMORY 私有 Home 或项目团队长期 Memory 领域模型；匹配 SharedMemory 两个文件位于 vendored Effect worker 共享内存，与 AI Bot 长期记忆无关。T3 更适合作为会话、工作区、回执与历史上下文映射的代码依据，不是 Bot 长期知识源的直接实现。

## 4. 给 WillYou 的建议（候选，不擅改现行需求）

四层分离：

1. **模板/实例身份与 SOP**：全局模板只可复用定义，项目 Bot 实例以稳定 ID 掌握名字、Scope、SOP、Skill/模型和具体复核关系的版本；模板手动升级不能覆盖项目私有记忆。SOP 与身份权威来自结构化配置，不来自记忆。
2. **私有长期记忆**：每项目具体 Bot 独立存储，索引逐条事实/适用范围/来源、时间、revision、digest、状态；主题按需读取。只能在宿主明确授权的写入操作中新增/更正/遗忘。保留历史和变更证据，不存凭据，不跨项目复制。
3. **团队共享长期知识**：项目内独立知识条目与修订（共享白名单/状态/来源/可见对象），待确认和私有事实不直接共享；用经过批准的共享资料引用，不把成员私有文件夹开放给所有成员，也无需拷贝到每个 Bot Home。移除权限立即阻止后续读取/重新派发，旧工作快照仅合法审计可读。
4. **当前工作/会话/事实权威**：真实 task/run/attempt、用户确认、权限、审批、artifact.version/digest、当前状态来自宿主结构化服务；群聊天是独立的按来源归属/范围及长度限制的上下文窗口。长期记忆、共享知识、历史对话只能作参考，绝不能替代真实审核门禁或即时授权。

组装时，先确认实际受权且当前的 projectId/instanceId/attemptId，身份/SOP+实际 Skill/模型冻结配置；构造读取同一实例的私有记忆版本和经过授权的团队知识版本，记录精确 digest、选择理由、遗漏，以及有来源标注的群/任务历史。单次 launch 以冻结资料复现；后续新 attempt 验最新合法修订；授权/审批实时核对，不能因为已捕获历史 context 而放行。回退或重启沿真实会话绑定和已确认版本恢复，不盲重发。

## 5. 已执行小型上下文加载隔离实验

`python3 context-loading.py` **8/8 通过、exit0**（见 log/exit）。真实临时文件夹，三个同模板不同项目/实例的私有笔记索引+主题，两个团队共享知识，宿主可信合成 authority 和任务归属，测试：

- A/B/C 私有笔记隔离，同模板跨项目也不混；群消息只经过本项目窗口，不包含其他 Home。
- 只加载共享批准条目/许可读者，不加载候选未批准事实，按容量截断并显式记省略数；私有主题必须本人允许的精确索引。
- 错 owner、错项目、错 attempt、成员已撤权不加载；物理 owner 元信息错配不猜测。
- 手动编辑记忆至 v2，同 attempt 历史资料保持冻结，下一 attempt 读新修订；主题资料亦同。当前宿主批准状态可刷新而不重写历史资料。
- 记忆中的历史批准文字与现在未批准冲突时，authority 仍显示未批准；记忆字段独立，仅参考。

**边界**：Python Loader 是 D13 候选逻辑，不是 Orca/T3/WillYou 正式实现；文件是 fixture，未测数据库故障/并发、OS 层文件隔离、真正 native model 消费、provider conversation 撤权后删除能力、持久快照复用、团队权限角色/UI。当前候选作用是明确加载顺序与权限/数据边界，不能凭模型“自称遵守”宣称 OS 防泄漏。预算按条目计数是最小例；正式需实际 byte/token 上限、敏感数据净化、老会话清理/fork/恢复、读取与写入入口同一权威 scope 及审计。

参考旧实际 M18-T02 bot-native 报告曾验证 9 个真实完成回合（两次合计）、实际读取独立 fixture SOUL/MEMORY/skill 与原生 cat 证据；该实证说明被选定文件可被模型消费，不证明当前 D13 正式团队知识/项目实例隔离及新合同已接线。下一轮应在实际 Bot 受权范围验证两个项目同模板、成员之间可见性、共享确认与撤回、重启恢复、私有与共享数据冲突且当前权限不由记忆授予。
