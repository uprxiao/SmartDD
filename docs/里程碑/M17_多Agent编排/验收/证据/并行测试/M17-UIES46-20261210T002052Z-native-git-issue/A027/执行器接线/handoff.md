# M17-A027 Codex 作者发行前核验

只读基线 /private/tmp/M17-A027-author-scope.1p9MAU1a/source。未启动 Codex、模型或网络。当前 NativeGitAuthorPermit 已纳入实际启动摘要、continuationHash 与 scope 原子签发，permit 仍只有 receiptDigest 和 commandDigest。现有文档投影显式拒此 permit，专用 MCP 入口只允许只读。

## 0.173.0 已证协议

| 协议 | 可当场核对 | 边界 |
| --- | --- | --- |
| thread/start 或 thread/resume | thread.id、cwd、activePermissionProfile.id 和 extends、approvalPolicy、approvalsReviewer，sandbox.type=workspaceWrite、networkAccess=false、writableRoots 与两条全局临时排除位 | sandbox 是 legacy 投影，不含完整读、拒绝、网络例外或具名配置正文。runtimeWorkspaceRoots 表示用于权限解析的范围 |
| config/read({cwd,includeLayers:false}) | 同进程实际合并 default_permissions、permissions[id].filesystem、network.enabled、继承和代理例外，以及 MCP 配置表 | 只按 cwd 解析，不是运行中 thread 的实际 OS ACL。approval_policy 可能为 null。如需追溯关键层来源，includeLayers:true schema 支持 origins/layers，本次未取相应实际 native 响应 |
| mcpServerStatus/list 的 full 目录 | 复用当前完整分页校验，核唯一已登记本地桥、精确工具名和 schema、无多余服务器或资源 | 核身份和当前 revision，不证明实际工具执行 |
| thread/read 或 permissionProfile/list | thread/read 返回 thread 和可选 readState。Profile list 是 id、allowed 和可选 description | 不返回活的完整权限 |
| turn/start | request 可带 permissions 名称和 approvalPolicy=never，不能同时传 sandboxPolicy | 回复只有 turn，无法确认本次参数是否保留到实际 OS 权限 |

实际 writer + 单桥 MCP 捕获的 named profile、workspaceWrite、真实写入根、networkAccess=false、两临时路径排除与合并 filesystem 拒绝都可逐项核验。审批实值是 on-request。另有实际 named readOnly + never，原启动与显式 named resume 都保留 profile。未带名称的历史 cold resume 曾返回 activePermissionProfile=null。writer + never + 专用 MCP 同组仍须实际验证。[Writer 实际摘要](/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/evidence/exact.json)

## 最小接线

1. 给 NativeGitAuthorPermit 增加经宿主校准的 writer 配置来源，普通 codexCliPermissions 或用户配置不能作为授权。固定可执行 SHA、配置物理身份和字节摘要、独一具名 profile 且无 extends、物理 cwd、明确独立对象路径及精确读／写／deny 映射。固定 HOME/CODEX_HOME、环境和会改变 scope 的参数。writer 的 approvalPolicy 始终 never，reviewer 可固定 user，所有命令、文件、权限批准请求直接拒绝，setTurnTier 也不能扩大批准。
2. CodexAppServer.open 组装 writer 的具名 profile 与审批，读取实际 startup reply 对比 expected。明确核布尔位和精确根集合，拒绝缺字段、重复或更宽路径。readOnly 分支沿用现有验证。把目录 expectation 改为只允许有明确 writer 证明的变体，继续使用 TaskCapabilityLauncher 的单桥和 managedContext 快照核验。
3. 在 AgentRunService.dispatch 的 beforeNative 回调前做 writer live config/read + 完整目录重核，复用订阅 prepareManagedSubscriptionTurn 的一次性 assertCurrent/discard。核 sealed 配置实体与字节、合并配置完整 scope、无额外网络例外、唯一 MCP、当前 bind/generation、角色、native thread、指定 clientInputId/choice 和目录 revision。订阅作者同时做订阅核验。配置正文不写普通日志，仅保留摘要及经过筛选的权限状态。
4. 用这个单次凭据进入已有 beforeNativeIssue 原子签发 scope＋预算。回调后、发 turn/start 前同步核 token、配置摘要和目录 revision。现有非订阅 Codex 在 startTurn 内才重新核目录，对 writer 须提前。明确重复同一 profile、never 和 cwd，无 sandboxPolicy。原生 turn/command rollout 可供事后 S 层取证，不是当前发行前置。

## 下一轮单条真实回环夹具

复用 /private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/a103-writable-mcp-catalog.private.test.ts、同目录 scoped-author-peer.ts 和 bridge.cjs。只执行 use('exact') 一次，去掉 use('extra') 及其断言。旧 exact 已抓实际 app-server stdio 与 config/read，固定真 CLI 0.173.0 和私有端点，执行一次批准写入，目录仅两项。把旧 opts 的普通具名路径接成新生产 writer permit。记录实际 initialize、thread/start、config/read、mcpServerStatus/list、host beforeNativeIssue、turn/start 顺序，核前者刚进入时控制端点仍零模型请求、零 turn。实际请求和 thread 回复必须同为 never，写根精确，之后仅一条本机批准命令。若加拒绝测试，优先注入合并权限或实际写根漂移，核零 beforeNativeIssue、零 turn，避免重复旧额外 MCP 对照。

仍需装配实际 writer qualification 和产品受理才能落实正式 A027。该回环组验证执行器与发行边界，合成模型响应及只列目录的 test bridge 不覆盖真实专业角色或实际业务调用。
