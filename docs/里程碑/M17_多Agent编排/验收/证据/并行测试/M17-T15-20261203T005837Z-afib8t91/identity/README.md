# M17-T15 R12 IDENTITY：实际配置路由的严格跨模型身份复核

依据冻结 R0.4 / T0.15 / A0.14 / R11，四项 SHA 均通过。当前用户明确批准对已经配置的实际模型作身份验证；此专项仅使用 R6/R11 已有测试配置的两条确切原路由、既有 runtime env credential，实际此前归档证据经 manifest SHA 比对。无生产代码、用户日常任务、账号数据或凭据文件访问；无额外模型/替代模型/替代推理服务、自动 retry 或重发先前 unknown 业务。仅两条独立合成且很小的 API identity-metadata completion（提示仅回复 OK，无文件/工具/用户数据），身份**取 API 传输和元数据，不取模型自报内容**。

## 1. TLS 证据与首轮阻塞

- attempt-001 使用 Python 默认 CA，RJModel 因无法获得 issuer chain，DeepSeek 因 chain trust 失败，**都在发送任何认证 HTTP 字节之前失败**，model requests 0。保留原始代码/失败。
- 无凭据 TLS 诊断确认此 Python default cafile 不存在；系统 SecureTransport curl 验证两个精确域名，DeepSeek 无凭据 HEAD /models 返回 401，RJ /v1/models HEAD 返回405（不把后者解释成认证通过）。随后仅使用已安装 certifi public CA bundle 进行无凭据精确 hostname verification，两域均通过。TLS checks 始终启用 hostname check/CERT_REQUIRED，未允许自签名、关闭验证、使用 -k、代理凭据或新域。
- attempt-002 才首次向两个域各发送已配置 bearer-auth 请求；直接 HTTPSConnection，不使用 HTTP proxy，无自动重定向／新 origin；每个 actual 请求均重新校验 TLS 1.3、subject/SAN、public CA 和 certificate SHA。RJModel 实际 cert subject rjmodel.rjupc.com、CA Google Trust Services WE1；DeepSeek 实际 cert subject api.deepseek.com、CA TrustAsia DV TLS RSA CA 2025。实际 network peer IP 为 198.18.x.x，仅是本地网络地址映射观察；不能当 vendor 后端硬件或直连网络拓扑证明。TLS 认证的是应用层 origin 域，而 CA issuer 不是模型 issuer。
- 实际四个选定 HTTP 请求（2 read-only model catalogue + 2 tiny completion）均 200。不存在任何 redirect；没有发 credential 到新 origin。记录实际日期、TLS cert、HTTP status/header 选定元数据和原始响应 body SHA/bytes，**不持久化原响应 body、assistant 内容、credentials 或用户数据**。两个完成请求的 body id 真实可关联本次请求；未观察到独立 request-id/upstream-request-id HTTP headers，不能虚填。

## 2. 真实 DeepSeek 官方 provider 证据（强于旧 native alias）

已核官方公开 issuer contract（不带凭据浏览）：

- [官方 Lists Models API](https://api-docs.deepseek.com/api/list-models/)：GET /models，id 是 API model identifier，owned_by 表示所有者，name 辅助模型发现；effort 是特定模型 thinking mode 的可选原生等级顺序。
- [官方 Anthropic compatibility](https://api-docs.deepseek.com/guides/anthropic_api/)：官方 base 为 api.deepseek.com/anthropic，支持 bearer 验证；Claude 名称可映射 DeepSeek API offerings，故 Claude 品牌/别名不是 Claude 模型真实身份。
- [官方 Messages API](https://api-docs.deepseek.com/api/create-message/)：实际 SDK path `/anthropic/v1/messages`，使用官方 DeepSeek model IDs、支持 bearer。公开文档是接口/发行者合同，不能替代本次 authenticated API response。

| 证据 | 实际观测 |
|---|---|
| GET https://api.deepseek.com/models | HTTP 200，实际确切记录 id=`deepseek-flash`、owned_by=`deepseek`、name=`DeepSeek-V4.1-Flash`，effort low/high/max，default high；与官方 issuer contract 一致。目录另有 deepseek-v4-pro / DeepSeek-V4-Pro，未在本专项实际调用。 |
| POST https://api.deepseek.com/anthropic/v1/messages | HTTP 200，实际 body type=message、model=`deepseek-flash`、id=`07f4206e-d98b-4424-8a21-b1d5d81b250e`、stop_reason=end_turn；HTTP Date Thu, 03 Dec 2026 01:02:58 GMT。实际报告 usage input9/output1，无工具项；no header request-id（body id 保留）。 |
| 结论 | 实际 bearer-supplied verified TLS 到官方直接 provider 域；官方 authenticated catalogue identifier/ownership 和 **本次 actual per-call envelope model ID** 一致，确认研究层的 **provider-reported canonical API offering/family identity** = DeepSeek/official API/deepseek-flash（实际目录显示 DeepSeek-V4.1-Flash）。不是只用模型显示名或 Claude 兼容别名。不存在独立 per-call immutable weights/version attestation，不能把目录 name 中版本字符串说成实际不可变 backend build 或物理模型签名。 |

这是本轮可证明的一条实际模型发行者及模型 offering 身份。有效实际 grade/账单仍不由这些字段证明（completion thinking disabled，仅身份研究），目录支持档不等效供应商每次实际推理有效等级。**并不要求无法实现的绝对硬件定位或物理机器身份才能接受一个官方 provider API 的模型 offering identity**；应以可信 provider authority 合同和本次确切请求证据为依据，并保存身份变化与证据期限。不转写生产实际每个 attempt 的认证逻辑，也不自动把本次独立 metadata completion 追认为 R11 先前 native turn 的 upstream per-call 回执。

## 3. 实际 RJModel 网关证据（仍不能证明上游不同模型）

| 证据 | 实际观测 |
|---|---|
| GET https://rjmodel.rjupc.com/v1/models | HTTP 200，精确记录 id=`gpt-6.1-sol`、object=model、owned_by=`OpenAI`、created=1791466506（实际网关字段，记录原值）。 |
| POST https://rjmodel.rjupc.com/v1/responses | HTTP 200，实际 model=`gpt-6.1-sol`、id=`resp_02c997091805862e016b10bfbba28481908d79db257e7976bb`、status=completed、created_at=1796259771；HTTP Date Thu, 03 Dec 2026 01:02:57 GMT。实际报告 usage total16/input11/output5/reasoning0，无工具项。没有 header request-id/upstream id。 |
| 边界 | TLS/证书与 HTTP 确认 origin 是 RJModel gateway，不是 OpenAI official provider。authenticated gateway catalogue 的 owned_by=OpenAI 与 per-call alias 是**网关报告**；实际无独立 upstream canonical_model_id、issuer/provider/version、model signature、system_fingerprint 或能由可信上游 authority 核验的请求关联字段。没有实际官方 OpenAI origin 可验证本次底层路由。不能从 alias 拼写、HTTP server/CDN、TLS CA 或 gateway 自报 owned_by 推出 OpenAI 物理模型或与 DeepSeek 一定不同。 |

## 4. R07 严格跨模型候选结论

**这两条已配置实际路由之间，仍不能宣称严格跨模型身份已证不同**。已从“全部只是 native/显示别名”显著推进为：一条直接官方模型 offering identity 有真实当前认证 API 证据；另一条只有当前 gateway alias+owner 声明，底层 canonical issuer 仍 Unknown。所以 strict RJModel vs DeepSeek 仍阻塞，不降低硬要求。另一 DeepSeek offering 仅目录可见未实调，不能凑第二个实际模型；其他配置路由可用单独可信的官方 per-call model identity 证据补齐（另组 AGY 验证独立，不在本专项替代或重复）。

建议候选 authority contract：
1. 宿主冻结可信发行者/API origin、provider/profile revision、per-call ID/model metadata 与官方命名/别名映射；验明本次确切配置及实际终态记录。以 canonical provider-reported offering ID/issuer 核对，不按面板显示名或兼容品牌。
2. 直接官方 provider 可由 verified TLS authority + published API contract + authenticated selected catalogue + matching actual per-call response 建立可操作的模型 offering 证据；不强求无现实 API 能提供的硬件 attestation。
3. 间接 opaque gateway 若要 strict 资格，需取得可核的真实上游 canonical identity/authority 及本次请求绑定（例如供应方可独立核查的权威回执/明确可信路由契约）；当前只有 gateway 自称 owned_by，不能升级为独立官方身份。实际每次 attempt 的 source/receipt、版本与 route 变化仍须独立验证。
4. 严格 pair 必须两边都满足可信身份且实际 canonical 模型 ID 不同；不知道就保留 Unknown。定义允许同模型独立会话时另按同模型档位证据，不能偷偷降级严格定义。

实际本轮 2 tiny model completions、0 probe retries、0 redirect、未执行实际模型工具或外部操作。无 native 子进程长时间存活；Python/系统 TLS 无凭据诊断命令已退出，HTTP socket finally close。所有归档文件做继承两种 key 的 exact-value 检查不包含任何密钥，只有安全元数据及 hash。实际 cost/physical identity/effective grade 未证实。正式 M17 通过 0。
