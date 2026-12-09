# DEV114-A 追加 · M17-A066 实际 Claude 估算 + 同实际配置预算拒绝独立裁决

## 裁决：关键真实 I 缺项已补齐；整例仍部分（不增加正式用例）

从已正常结束的授权独立 synthetic live-v2 读取 driver-safe-result、relay-state、两个 exit。另在全新独立私有目录仅复制本次 synthetic DB 物理字节，用 SQLite immutable/read-only/query_only 和列级 SELECT 白名单，只返回安全身份、计量、原候选/回执状态、行数及布尔值。不读 app_secrets、认证/端点/Key、用户正文、raw native 日志。原 DB 与副本 SHA、原 inode 前后不变且无 sidecar；完成仅删除自己独立副本，DB 不入档。未重启、无外部操作或生产/Git/正式账改动。

实际 driver 源 manifest SHA e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db；实际 Claude Code 2.1.334；已获准实际 provider 走独立私有本机 relay，worker无真实Key，只有本次 local token cipher fixture。这不是打包 App 本身的安全存储。

## 1. 独立核证本次真实 I

独立安全投影：independent-live-projection.json；原 source SHA：
- driver-safe-result.json: 7976a40c91f38ab75d7049a28d0fcd421e54846464a525322ca9a5e6230900c8
- relay-state.json: ad14261b8480853ea9e91a6fafecd8a6018c4312571e5e41ac757577cf3da822
- 原 synthetic DB: 67295efe981bf4527355997acf4ff9d5e3278d96185b414871666d53cee98fd1（不归档原字节）。

真实上游共3个 HTTP：1 ping 200 SSE 停止、1 native 原400明确响应、同一个 native 逻辑回合实际原生回退200 SSE 完成。allRequestsSynthetic=true、relay closed、worker/relay退出0。不重新发行或把400算成功；实际 native 逻辑回合1个 completed，非两笔实际完成、非硬额度期间发行。合成短文本、0工具/MCP。安全原 SDK totals 0.002104 USD、input451+output15=466 tokens、costBasis=list；同真实 native fresh-query/resultIndex0，确切 run/binding/generation/confirmed native session、原 prompt/result UUID 全同。原估算 valid/conflicted=false、estimate持久seq12（确切dispatch/start之后）、terminal seq13。实际 receipt digest 813614cff418678195b36511637da242b4dc8cb297e6b620c3d7c33d371543f2。独立 DB 核原run stopped/ended，driver记录原进程stopped、exit0。**客户端估算2104µUSD及SDK原tokens，不是实际扣费或硬金额保证，不是正式 Work/Attempt 用量；A065不顺带通过。**

### 同一个实际配置与原预检的物理核实

- 正常生产配置 source=provider，provider revision1，安装实际 Claude工具2.1.334，claude-opus-5-5/high 为唯一具体实际 Profile所选可用 offering。实际普通 run/binding 的Profile与后继预算检查精确相同，当前 observation digest 一致；worker没有真实Key，仅本次合法 relay/cipher fixture。不能冒产品 App 正常安全存储。
- 新独立候选明确 controlled preparation，真实 Native 资格 unverified。原 DB 被拒实际 launch 的 candidate_json、expected_config_digest、candidate_digest 和 proof.executionFactsDigest 均存在，三个摘要均确切64。driver安全 projection 的 executionFactsDigest:null 只是未投影，**不是实际缺候选**。唯一 lead member 的原真实冻结 model.kind=profile/同具体实际Profile ID/model/effort，原 plan validated、ref精确、goal-and-plan verified，未封存给 Run。角色/权限等其余门按合同仍 blocked或not-required；不签伪Native资格。
- 原预算 ordinal1、actor_ref=local-user、hard USD maxMicros1000000、maxTurns 和 estimateLimit 均null。真实 budget专项 blocked，明确缺真实强制金额、在途证明，不能以客户端估算或次数保证最终费用封顶。原 prepare 和同key accept 均 rejected，receipt same，原终结preflight-blocked/noRun。实际 Work仍confirmed/noRun。真实 count before=after，旧普通及受控前置2 task/2 capability run/2 turn 保留，无新增；WorkRun/Attempt/Admission/BudgetOp/NativeProbe均0，实际run均已终结。原成功估算与 hard 负向请求分开。
- 原数据的安全归属与持久回执经过独立 immutable SQL 指定字段核实，不只信 driver summary；未读取全部候选或任何正文。原源/副本不变，自己副本已删除。

因此此前 DEV74/76/94 所缺的**真实客户端估算第一配置、同一真实Profile原 hard预检、同键拒及零新发行 I** 已真实完成。不是新正式 Work、Native权限或真实收费。

## 2. A2.0 F8 / U-I-E 原合同裁决

A066 F8：“一实际只报客户端估算的配置，另一有实际可兑现派发次数型规则”，U/I/E。无要求能兑现硬费用，也不应在拒绝 Work 里发一次真实模型。

| 原步骤 | 已有严格证据 | 状态 |
| --- | --- | --- |
| 1 明确要求硬费用上限，真实预检 driver 计量/在途/执行能力 | 原DEV72 U/I，DEV74真App硬额度；本轮实际2104µUSD当前Profile与真实原预算拒绝 I完全相连 | 实际配置 I 缺项完成；当前真实第一配置 E 未执行 |
| 2 试受理并查实际调用 | DEV72真实原拒；本轮 exact实际Profile、唯一原拒同key、0新实际模型/原before=after/0正式Work/Admission/Budget/Probe | I 真拒通过，非实际受管派发 |
| 3 另一可兑现派发次数 | DEV72独立受控真实M14/Host 4管理回合/单交付，DEV74独立真App 档位2 原已用1、预算专项verified，真正其他门仍拒 | 已有分层，不重复 |
| 4 查看实际说明/预算已知状态 | DEV74真App 5观察实际硬额故障/有限次数/unknown，DEV76真App5观察实际金额/unknown但为合成SDK；本轮真实Profile+估算+拒绝是真I，actualApp=false | 真UI局部已证；第一实际 estimator配置下的 E 身份与可见闭环缺 |

### 是否必须同一个物理 Profile UUID 跑 E？

**不要求同一个物理 DB/UUID 跨 U/I/E。** 原用例可分层；AGENTS明确单条可拆层、全部约定层级通过才整例。可以用正常独立真实 App 内经严格确认、同实际版本/模型/真实provider联结及客户端估算配置契约的等价 Profile；不必迁移本已关闭DB或要求不必要重发实模。

但**第一实际 estimator 配置是 F8 业务前置，不可用旧 synthetic/legacy 真 UI 代替它在 E 的实际调用路径**。DEV74 的两个 fixture Profile无真实provider/实际资质（legacy/login），虽真App5/5，不证明真实当前Profile在真实App正常加载、预算保存和原UI预检。DEV76 E 数值为受控SDK。此前DEV94静态合同明确：“不能用旧 legacy E 的身份代替实际估算配置”；“不能在本辅助 witness 退出后复用不能解密的临时 cipher、复制 secret、写假资格或把旧E预检拼上去”。本轮新 I 填满同配置估算→预算门缺项，却明示 worker仅local token cipher fixture/actualApp=false。不能用各层各自有过绿来放宽实际业务 E 前置，更不能以本轮临时cipher覆盖真实App系统安全存储。保留旧真E的实际作用；不额外要求真钱收费或先取得全部Native资格。

所以严格整例仍部分。不同于此前，**不再把真实SDK估算或同配置 I 记为缺项**；只剩具体真实E前置/执行。

## 3. 最短尚缺 E（不重复已过）

- 正常独立真实打包 App 有真实安全存储及合法实际 Profile。若可核同当前估算配置的等价实际身份，复用已证估算，不为本例另发实模；核确切 provider/config/runtime/target 与实际安全状态，而非相同产品/模型名字。不能把本轮关闭的 relay/临时 local cipher、auth文件、旧库塞入App。若等价或实际 secureStorage不可核，只保留缺项，待用户授权安全独立上下文。
- 真 UI 原独立合成 Work（合法候选、同实际配置）按原步骤保存显式 hard amount，执行真实 prepare、查看专项正确拒及说明/预算已知状态；原key无新增运行/发行。其它Native资格可独立仍拒。真实E操作、回执及闭库另留证；零新业务模型。无需重复 DEV74有限次数或DEV76显示。
- 不为A066验收实际费用超支、取得Native资格、把普通SDK估算强归正式 Work（A065独立）；本人正常安全系统/登录前置集中最后一次，不索密码、Key或验证码聊天，不改日常App。

## 4. 白名单

仅 review.md、independent-live-audit.py、independent-live-projection.json、archive-sha256.txt。审计只读本轮明确关闭synthetic DB独立字节副本及安全指定 JSON 字段，并删自己副本；不要归档 DB、HOME/secret/credentials、用户数据、原正文或原native日志。无公共生产/账/Git改动。新增整例0。


## 5. 分层裁决澄清（协调者追问后的独立复核）

A2.0 的层级释义明确：I 为实际服务、SQLite、M14/M13 真入口及必要真实原生模型；E 为可追溯真打包 App 的真实 UI 及真实后台结果。再只按上述原 A066 四步骤逐项反查，**没有能够独立列出一个原文另有的实际 E 动作或明确预期尚未验证**。现行 work-group.tsx:501–526 BudgetEditor 从原 botControls budget/saveBudget 读取、保存及显示各类金额/次数，未按 Profile 或 provider 品牌选择不同表单；169–172 原 prepare/rejected 的 checks 和 settlementChecks 由同一真实后台回执投影 c.actual。旧 DEV74 已真实执行这两类 UI 保存和预检及未知状态；DEV76 已真实渲染当前估算与未知。新 live-v2 真实估算/原 actual Profile/原同键硬拒绝/0发行 I 与旧真 E 分工可明确映射每一原动作，并非用旧 E 本身证明实际 provider。

上述独立“部分”是将 F8 的第一真实估算配置严格要求贯穿 E 的保守解释，理由是旧 DEV94 的明确身份提醒；不是原用例另有一条系统安全存储或同物理 Profile UUID 的硬行为判据。若协调者按已认可的 U/I/E 拆层，在精确当前业务服务及 UI 合同等价的复核后采用分层互补归账，整例 PASS 是可辩护的，不需要追加这项不存在的用户测试要求，也不应为消除这一保守疑虑重发真实模型或要求本人重办登录。若采此裁决，仍须如实注明：此 actual Profile 未实际进入打包 App、未核正常 App 安全存储，DEV74 的真E是独立非真实供应商夹具，live-v2 是真 I；A065、原生正式 Work/角色/权限、系统安全存储均不因此通过。本独立意见不改公共账，最终按协调者据原合同的裁决。
