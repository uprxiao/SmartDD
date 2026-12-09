# DEV111 · Codex 0.173.0 隔离账号、目录、受管资格边界独立复核

## 实际证据范围

本批未启动 Codex CLI/App、访问任何实际凭据或外部。只使用 DEV100 曾在空私有 HOME/CODEX_HOME 实际由官方 0.173.0 离线生成的 schema（当前 wrapper SHA 与原完全相同），对24个精确文件作安全字段投影；原 DEV110 382 paths 冻结源逐 SHA 核对。在新临时根内用纯合成 metadata、内存 SQLite、现行生产服务及 FakeChild 无真实进程协议替身，执行6测试。真实账号进一步只读证由协调者独占，不从其日志抓任何原值。

## 协议结论

- **账号观察。** account/read 的 refreshToken 可选 boolean，明确 false 只表示不主动要求刷新。GetAccountResponse 仅 requiresOpenaiAuth 必需，account 可缺或 null；chatgpt 分支 type/email(nullable)/planType 必需，workspaceName 可缺/null；没有 accountId。顶层 userId 可缺/null，若真实非空，是官方明确的 ChatGPT user ID 字段。当前生产 catalogAccount 仍以 account.accountId 或 email/plan 摘要，非新严格账号合同。用户显示名/计划不是精确账号身份。
- **路由。** 默认离线 schema 的 GetAccountResponse 根 properties 未列 workspaceRouting，但同文件明确 WorkspaceRouting 定义（三个 required：accountRoutingOverride、backendOrigin、chatgptAccountId），协调者已实际观察此字段；必须以当前实际版本和响应结构确认，不能把定义存在当所有响应都有。chatgptAccountId 是具体路由账号字段，schema不保证其独立、全局稳定、跨账号的 workspace ID；与非空 userId、实际受权scope/官方客户端身份、真实路由事实结合，缺项留未核。禁止记录/传输原 ID、email、auth URL、原始诊断等。
- **通知。** ServerNotification 精确 account/updated（authMode/planType/reason均可空或缺，不含账号ID）、account/gatewayOAuth/changed（含providerId/status，可能有认证相关URL/error，不输出 raw）、account/rateLimits/updated（rateLimits非身份）、account/login/completed（success不是持久账号鉴定）。account/updated 的 workspaceRoutingReady 说明同已认证 owner 的初始 routing discovery完成，不是新身份或授权通过。认证/路由/账号改变应使现行scope观测失效；要认定下一次目录，重核当前官方身份。服务端外部 auth refresh request原宿主拒绝，不能改变。
- **Thread／Turn。** 原 thread/start 请求 cwd/sandbox/approval 可声明；thread/resume 必需原 threadId，支持原 cwd、sandbox、approval。对应响应必需 thread、cwd、model、modelProvider、sandbox、approvalPolicy、approvalsReviewer。turn/start 必需 threadId/input，允许 turn 及后续精确配置变化；响应只必需 turn，不能当作 effective ACL。此默认稳定 schema 未列 root permissions/activePermissionProfile（有后者的定义或说明并不等于 root 事实），版本/字段存在不得自动承认实验权限模式。
- **只读不等于路径ACL。** 官方 ReadOnlySandboxPolicy 仅 type 与 networkAccess（默认false），没有读取目录allowlist。现生产 Codex readOnly 在 thread/start 用只读/不请求批准；turn/start 表明 readOnly＋不开放网络；明确拒只读角色的command/file/permission approval。此可证明意图及拒增权代码，不证明实际 macOS下只能读指定项目/私有Work、更不是完整主机访问隔离。原 M17 项目权限、独立角色、冻结Scope、实际有效权限、支持文件与允许方法必须独立验证；不因 CLI model 能执行文字而授予受管资格。
- **MCP 目录。** ListMcpServerStatusResponse 定义 tools/resources/resourceTemplates/authStatus/runtimeStatus 等；表示发现/连接，非资源读写ACL或实际消费。权限请求的 required scope/identity字段和 response permissions/grant scope是独立授权协议，不能因为目录可见、请求存在或默认 mode 就自动授予额外权限。原用户授权、现行M17 gate、provider位置与工具隔离保持。
- **压缩。** thread/compact/start 只需 threadId，ACK 空形状，无终态/恢复证明。应关联实际同 thread、turn/started+thread/compacted 或 contextCompaction item/completed、turn/completed，核原身份及真正角色/必要输入恢复，避免ACK当成功。协调者已取得实际两个模型的手动压缩样本；那是另证，不由本批合成协议或 schema代替。

## 现行生产的受控独立结果（2绿／4拟新增严格契约红）

| 测试 | 实际 | 含义 |
|---|---|---|
| catalogAccount 的账号读取 | refreshToken=false, 无已知账号→undefined；摘要存在且不输出身份 | 现有原生 metadata 边界是良好起点；不证明身份充分 |
| schema userId 精确区分 | 两个不同合成 userId，同显示字段，当前摘要相同；userId非空且email=null不识别 | 现行目录摘要不满足新严格scope，需使用真实 schema身份和路由语义 |
| 未观测账号但目录 confirmed | 当前 status=ready，合成目录一行、disk cache 0 | 仅内存 ready 仍不能冒新scope可用 |
| 已期望A，合法刷新期间身份变化B | 加载后在原期望scope返回 ready B行 | 新严格scope必须拒变更、保留旧观测但不授新ready |
| FakeChild 实际 Codex driver 收到账号更新 | 真实 production notification处理已观察，但第一次目录消费仍返回旧合成缓存；account/read1, model/list0, turn0 | scope级通知、cache生命周期失效需新明确设计 |
| 真实 M14 host 异步发行前撤权 | beforeNative await期间撤销；原accepted、native_turn=null、controlled start0 | 可复用现有 assertCurrent/async gates；当前授权与真实native绑定仍须明确接线 |

四红是对 **拟新增严格独立账户选择合同的测试**，并非用现有普通M14显示缓存口径假作产品攻击复现。所有输入/账户/模型均合成；实际账户/原生/供应商/网络调用0。现有普通显示语义不被无谓改变。

## 最小工程建议（依原授权，不提供规避路径）

1. 先纳入明确受信的、默认拒绝的独立配置账户能力；使用官方当前 userId 与实际确认的 routing/account facts 的无秘密表示。仅由主进程维护，保留原 SMARTDD_CLI_HOME 安全默认，不允许 renderer/DB/cache自证，未知或不一致则不可用。
2. 严格 scoped catalog 与普通便捷目录明确分层。已有 scopeKey/cache可作为展示，但不是真实账户资格；此新scope在启动、读取前后、异步回执提交时都要求当前实际账号和host/root权限一致，身份未知、改变、已取消或关联版本失效不提交新ready。账号通知使原观察失效；重新读取真实身份前不拿旧结果作正向选项。保留普通缓存既有行为与回归，避免全局改登录。
3. 真正执行授权与目录可读授权分开。复用现行 AgentRunService.dispatch 的 preissue assertIdleRunCurrent 和 await后复核，再结合真正 scope owner/取消/账户证据；确保实际新发行前最终确认原键/预算/许可；不重复旧未知。实际 host/skill/ACL/K gate 均维持原判据。
4. 目前 ReadOnly + MCP目录不能满足精确项目读访问的原M17 native资格。不因当前两手动压缩真样本就把 Codex SDK、普通工具/账号登录当完整受管 native ACL。另需真正现有安全执行器提供和独立实证的物理限定；没有则保持具体缺项。
