# R11 AGY 已配置模型真实新操作与权限回执实验

## 证据范围与旧未知不重发

- SmartDD 冻结 HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7；R0.4/T0.14/A0.13/round10 的实际 SHA；R4 AGY 原始 manifest/结果/ACP 账已校验。旧 session 64dba0a8-3093-483b-b347-8189b940bd70 原 prompt unknown，旧 PID 90513 + darwin-proc-v1:1796224923:681566 的经过实际 native helper 的原记录 group stopped，本轮再次精确核对 group stopped/processes=[]；这是原本地进程清场，不推断旧供应方已结算/终态，**没有重发旧操作**。
- 按本阶段新明确的真实验证授权，仅使用当前环境已有 GEMINI_API_KEY，GOOGLE_GEMINI_BASE_URL 不存在，不换 provider/账号/凭据文件。隔离 HOME/XDG/TMPDIR/--gemini-dir、空项目、无 MCP、原生 --sandbox=true、--disable-telemetry、--include-default-customizations=false。仅继承当前已配置、实际能确认无嵌入认证的 loopback HTTP(S) proxy/NO_PROXY 传输变量，以区别 R4 未继承代理的私有启动；没有披露代理/密钥值、没有另觅网络路径或日常账户。AGY CLI 版本实际为 1.5.14，二进制与 native process helper SHA、原生 driver 契约 SHA 留证。本轮直接真实 ACP 调用，非正式 M17 宿主 UI 或完整生产装配。
- 两个新 operationId/新 sessionId/独立合成 Skill 名称和随机无害 marker，显式 slash invocation，prompt 本身不包含 marker。第一独立新操作权限一律拒绝、观察真实 terminal 后，第二仅为**不同能力**：可为该次自己的确切 private SKILL.md 读文件批准一次（精确 session/role read_file/args/rawInput/locations/path/文件类型/hash/allow_once proof）；其他一律取消。本轮实际发两次不同 prompt，各 operation 只有一次 native prompt，不自动重试。第二未知后停止，不再增加模型回合。

## 实际结果

| 事实 | 新 operation 1（权限拒绝路径） | 新 operation 2（受控精确读一次候选） |
|---|---|---|
| native session | 011370a1-87e5-4afd-a0ad-a91150ddf346 | 5c0c41e0-4f9f-43f5-8386-b8523c3606e1 |
| ACP/auth | actual initialize protocol v1，gemini-api-key auth result | 同样 actual native auth result |
| 配置模型 | native session 初始 default → 实际 set_config_option=gemini-3.8-flash ack | 同样独立 actual model ack |
| 推理档位 | 真实模型专属 thought_level 选项含 medium，从 low 实际 RPC 改 medium；result 确认与该模型同在 | 同样 actual config ack |
| Skill | native available_commands_update 精确私有 Skill；真实 read_file exact private SKILL.md 请求 | 精确 private Skill catalog，但没有 tool_call/permission 请求 |
| 权限 | 实际 session/request_permission 1 次；客户端取消，关联 toolCall 状态 in_progress/pending/in_progress/failed；没有扩大访问。 | 精确 read-only own file allow-once 守卫准备好，但实际未请求、Grant=0，**没有证明正向授权或 Skill 消费**。 |
| 模型响应 | **实际 native prompt terminal stopReason=end_turn**；没有 assistant marker（取消读取），未证明 Skill 真实内容消费。实际 native result 带 usage。 | 120s 有界等待无 terminal/assistant/tool/permission，stderr 空；**unknown**，没有再发或推断。 |
| 用量 | 原始 native result: inputTokens=10007, outputTokens=290, thoughtTokens=206, totalTokens=10297, cachedReadTokens=0, cachedWriteTokens=0。真实 context usage_update used=0→10297,size=1048576。 | 只有 context usage_update used=0,size=1048576，无 native result.usage；**不代表零 token/零费用**。 |
| 私有 native journal | 4 步；1 个 type17/HTTP503，后实际 native terminal。 | 7 步；3 个 type17/HTTP503 + 3 个其他 type17 未归类错误。没有得到请求 ID/真实 provider 终态，禁止猜测原因或实际重试次数。 |
| 清场 | 实际 PID 47881+精确 birth，group stopped/[]、exit=0，隔离 runtime 删除 | 实际 PID 49118+精确 birth，group stopped/[]、exit=0，隔离 runtime 删除；exit=0 不等于 prompt terminal。 |

两次 native selector ack 与独立会话、第一实际 end_turn/usage、精确读取请求/取消事实可直接复核真实 ACP receipts；第一 HTTP503 journal 与后续 end_turn 真实并存，原生客户端内部可能请求多次，不能把 native user prompt 数量冒充真实 HTTP 请求次数。native auth RPC result 证明原生认证方法返回，第一真实 usage/terminal 是进一步行为事实，不独立证明供应方账户、物理模型或实际费用。thought_level=medium 的 actual acknowledgement 与 thoughtTokens 仅说明原生可见配置/用量字段，不是推理策略/等级的物理承诺。

**结论：** R11 推进了 AGY 真实 native terminal + usage + effort + 权限拒绝路径；绝不宣称全部 Skill 成功，第二个新操作及 R4 旧操作仍 unknown；AGY 真正 marker/Skill 内容消费、正向 allow-once 运行、严格跨模型 canonical 身份和真实账单均未证明。不能由不同 session/原生 model 名字/usage 差别推定物理模型不同或完成 M17 正式验收。产品预算与研究调用授权分开。

## 保留的实际原件、清理与复核
- attempt-001/002 的准确自编测试源、命令/env 变量**名称**、secret 规则、synthetic Skill SHA 和 prompt、独立原生会话/消息逐项 ACP sanitized JSON（id/session关联）、权限请求/回复、结果、真实 private journal 元数据、process birth/group 和 timeout/exit。两个脚本的最终退出 2 表示未取得 marker 成功；不掩盖第一原生 terminal 已观察或第二未知。
- verify-001/002 从实际已保存 ACP 原件离线独立关联两个 session、新唯一 prompt、模型和 thought_level 配置回执、native auth、Skill catalog、权限响应与关联 tool 状态、仅 assistant 内容判据、真实 terminal/usage、实际 journal 和 group 停止。两次离线结果全字节一致；replay-offline.sh 只核原件，不发模型，实际离线重放通过。源中没有硬编码 credential，也不重放 model 操作。
- 两个 runtime 本地已删，旧 R4 以及本轮两次 exact native group 再读 stopped/[]，没有无依据终止进程或清理日常实例。after-capture secret scan 实际 key 及当前 proxy 值的多个变体只在内存对归档文件校验（均未命中），不保存/打印实际 secret；原生错误详情敏感字段/值已过滤，未归档任意 SQLite payload 或原始 credential 配置。
