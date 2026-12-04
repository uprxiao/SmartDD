# M17 第十二轮前置实验与结果（2026-12-03）

**依据：** R0.4/T0.15/A0.14，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7` / `feature/0.1.8`。用户明确要求再验严格跨模型身份证明和 AGY Skill 正向读取；正式集成/打包另行验收已明确。使用既有配置模型的隔离新操作，不复用旧 unknown，不改生产、用户日常数据/凭据或原型。见 [冻结输入](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T15-20261203T005837Z-afib8t91/轮次记录.json)、[总清单](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/manifest.json)。

## 1. E10 严格跨模型：供应方权威证据能否取得

本轮把“真实型号身份”具体区分为**可信供应方针对实际单次调用确认的模型 offering/family**与供应商内部不可见的物理权重/硬件。WillYou 严格跨模型需要前者（或其他可独立验真的上游等价证明），而非无法实践的硬件证明；显示名称、模型自称、客户端声称、不同 Profile 或网关别名不足。当前 R0.4 策略不改：默认允许独立会话，严格要求未证不得放行，不自动降级。

### 1.1 实际配置路由直连验证（真实调用，不是旧 native turn 的回执）

独立验证者使用冻结 R11 已配置 RJModel 和 DeepSeek 原地址，现有 env credential（不读文件、不输出值）。首次 Python TLS 信任库缺失，两个 origin 的认证 HTTP 请求未发出；无认证系统 TLS 校验和本机已安装公开 CA bundle 诊断后正常校验确切 host/SNI，未禁用证书检查、未跟随重定向。实际各一次目录 GET、各一次极小模型内容生成：

| 路由 | 目录与真正响应（均 HTTP200，真实 TLS host 核验） | 身份结论 |
| --- | --- | --- |
| DeepSeek 官方 `api.deepseek.com` | `GET /models` 返回 `id=deepseek-flash`、`owned_by=deepseek`、`name=DeepSeek-V4.1-Flash`，支持 low/high/max；真实 `POST /anthropic/v1/messages` 返回 model=deepseek-flash、服务器 message id `07f4206e-d98b-4424-8a21-b1d5d81b250e`、end_turn、usage input9/output1。 | **官方供应方 offering 身份取得实际证据**（认证 API，目录与 per-call 元数据一致）；非不可变权重/内部有效档位或实际账单。 |
| RJModel 网关 `rjmodel.rjupc.com` | `GET /v1/models` 选中 `gpt-6.1-sol`、`owned_by=OpenAI`；真实 `POST /v1/responses` 返回同 model、独立 response ID、completed、total16。未携带可独立核实的 OpenAI 上游 issuer/canonical version/上游 request id 或等价证明。 | **网关身份声明真实收到，但仍非独立上游模型证明**。TLS 认证的是网关的域名，不是 OpenAI 的服务响应；owned_by 字符串不能补足第二个可信 offering。 |

官方合同来源：[DeepSeek /models](https://api-docs.deepseek.com/api/list-models/) 说明模型标识、拥有者、提供方模型 offering 元数据，[Anthropic 兼容及别名映射](https://api-docs.deepseek.com/guides/anthropic_api/) 确认该 origin 是 DeepSeek 官方兼容接口，别名可映射到同一 DeepSeek offering。目录可帮助规范化，实际调用返回须同一次 operation 绑定。两次实际直接生成成功，无重定向、探针重试、日常内容/凭据输出；原 TLS 失败和实证 source/receipt SHA 均保留：[直接验证组](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/identity/README.md)、[真实四 HTTP 回执](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/identity/attempt-002/result.json)。

### 1.2 Google 官方 provider：实际可查询模型，但本次未取得成功生成回执

另由协调者通过已配置的 GEMINI_API_KEY，针对官方公开合同中确切 `generativelanguage.googleapis.com` origin 做新的小型独立诊断，**不是 AGY 历史 native turn 的替代回执**。最初 Python 已启用 TLS 检查但校验库失败（URLError；无认证 HEAD 重现证书链校验失败）；以系统原有受信任 curl、无认证 HEAD 实际 TLS verify=0、HTTP404 后，改用系统 CA 完整校验，无 `-k`、无重定向。凭据只通过 stdin config，不传给不同 origin，不入命令 argv 或归档。官方 [Models API](https://aistudio.google.com/api-reference/models) 提供资源字段，[GenerateContentResponse](https://aistudio.google.com/api-reference/generate-content) 有 output-only 的 modelVersion/responseId；只有目录不是执行证明。

| 精确已配置模型 | 实际认证目录 | 新直接生成回执 |
| --- | --- | --- |
| gemini-3.8-flash | HTTP200，exact resource `models/gemini-3.8-flash`，支持 generateContent | HTTP503 UNAVAILABLE，未返回成功 modelVersion/responseId |
| gemini-3.7-flash（明确不同 operation/model） | HTTP200，exact resource | HTTP503 UNAVAILABLE |
| gemini-4-neon（实际官方列表可用，非 Flash） | HTTP200，exact resource | HTTP429 RESOURCE_EXHAUSTED |

还实际 GET 单页 `/v1beta/models?pageSize=100`（67个模型，无下一页），与 R11 已有 AGY native catalogue 逐字精确求交集：3.8/3.7/3.6-flash、4-neon/carbon/hydrogen/argon 共7项，native 中列出的 3.1-pro 不在此 API 目录（另组实际 exact GET 404）。不能将目录不一致解释为某个未知的内部路由或自动换人。三个独立的直接生成均得到供应方 HTTP 明确错误，非 Skill 操作，不再发送更多模型请求；503/429 的具体账户额度、服务负载和计费原因未独立证明。

[直接Google组](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/audit/manifest.json) 保存 exact catalog、JSON selected fields、实际 HTTP/TLS/status/error code、请求/响应 SHA 以及最初 TLS failure；未归档原始敏感响应。两 Flash 503 与 R11/R12 AGY 上游503事实一致，不能仅凭时间相关性断定所有 AGY 故障同一根因。

### 1.3 独立严格判定审计

复核 R11 真实原生 RPC 中 Codex thread/model/provider、Claude message.model/ID、AGY catalogue/modelId 字段，当前历史净化记录无可核实际上游 Google modelVersion 或直接 issuer-to-native-turn 绑定；不推断底层供应方从未提供。真实源对照：
- 真实 `gemini-response-relay.ts` 当前 diagnostics 只保留 count/credentialMatched/httpStatus；且 `antigravity-acp.ts` 仅配置 GOOGLE_GEMINI_BASE_URL 时接该 relay，并非自然存在的每个 AGY 运行的 issuer receipt。
- 真实 `claude-sdk.ts` 当前 assistant item payload 持久化 reported model，不等于独立 HTTP 来源证据；Codex native reported model/profile 不能代替不透明网关的 upstream authority。

将 R12 实际直连及 Google 目录/失败元数据带原文件 SHA 归类；同源离线两次输出完全一致，使用已归档原件再重放一次一致。**实际 one issuer-confirmed offering（DeepSeek）；实际 strict 双模型对仍为0。** 给同一实际 receipt 改 display alias 仍拒绝；同 canonical family 不同 ID 仍拒绝；不同 issuer 的合成正例仅 test-only；未绑定实际 native Attempt 的 direct receipt 不能作为旧/其他 Worker 的 strict 证据。详见 [实际判定和原生字段审计](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/audit/issuer-assessment-002.json)、[可重放脚本](实验/e10-provider-identity-assessment.py)。

**产品级的可行解法：** 从已核验官方 origin、实际 provider catalog/version 或已验证 upstream attestation 得到 canonical offering，随真实 Worker/Review Attempt/session/turn/request response ID 和冻结 Profile/模型/实际操作绑定，保留来源和原回执摘要；严格策略要求两实际不同 canonical offering 且每项实际凭据可验。经正式宿主实现后才可为正常 native 运行提供该证明，不把独立探针回执 retroactively 附给历史任务；网关若不提供独立上游身份证明则仅支持普通独立会话。严格模式没法满足时明确阻塞，普通默认仍可用，不能偷偷替换选定模型。

## 2. E05 AGY Skill 正向读取再验（真实权限/模型终态）

R11 已明确证明一个真实 permission request 的拒绝/failed tool 以及原生 terminal+usage；另一个不同新 operation 超时。R12 不重发原 operation/session，复核旧 native root 准确身份均已停。基于 R11 实际权限原件，对新的私有 Skill 精确 allow-once 谓词做离线验证：只允许自己本次冻结 SKILL.md 的路径、session、tool、文件类型和 SHA 均可核的读取，单次消费；错范围/旧 session/错 path/重复/内容漂移拒绝，11/11。离线谓词不等于 native 实际请求到达。

| 新的不同验证项 | 真实结果 | 判定 |
| --- | --- | --- |
| AGY 3.8-flash / low | 实际新 session/auth、selected model/effort、唯一私有 Skill 原生 catalogue 确认；一次显式调用，120秒无 permission/tool/grant/marker/native terminal/实际 usage，private journal 实际4次 HTTP503；回执 unknown。 | **未证明正向读取或 Skill 消费**，不重发；context used=0 不计实际费用0。 |
| 独立 Pro 候选 gemini-3.1-pro | 新 native session 实际 catalogue 宣称该型号；真正官方认证 exact GET 返回 HTTP404 NOT_FOUND（TLS verify0、无重定向）；与官方列表交集一致。按 guard 在 model prompt 前阻塞。 | 0模型调用，不自动切换；native catalogue 非真实可用证明。 |

这次没有到达实际正向授权、read completion 或 Skill marker。两项准确进程组和原旧组均实际停止、独立 runtime 清理、净化证据两次离线验证一致，不将夹具、旧负向或本地 group stop 冒作正向运行。见 [AGY 组事实与原件](../验收/证据/并行测试/M17-T15-20261203T005837Z-afib8t91/agy-positive/README.md)。

## 3. 第十二轮结果及边界

本轮实际新生成操作：2条直连 RJ/DeepSeek 完成，3条 Google 官方明确 HTTP 错误（503×2、429×1）、1条 native AGY prompt unknown；另 Pro 硬前置阻塞、未发行 model prompt。目录 GET 和离线重放不计模型回合。未盲目重试未知或改变生产。严格身份从“仅客户端/原生报告”推进至一条实际官方 offering 权威证据，第二条未证；AGY 正向验证未通过，但已由独立官方直接请求获得更强上游错误证据，不是凭推测归因权限验证失败。

**仍待实际外部条件改善：** AGY 当前 provider 可成功生成时，继续独立新 session/唯一私有 Skill 的真实 allow-once→实际工具 completion→marker→terminal/usage；Google 取得真实 per-call modelVersion/responseId 或其他真实可信第二供应方 per-attempt proof 时，再验证实际不同模型对。正式宿主、迁移、权限/打包 App 的集成验证仍须用户另行评审开发，不将本轮当正式 M17 通过。R0.4/P0.5 不改，技术 T0.16、用例 A0.15 记录新增判据和实际结果。
