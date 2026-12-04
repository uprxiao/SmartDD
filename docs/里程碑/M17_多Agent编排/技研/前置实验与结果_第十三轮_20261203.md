# M17 第十三轮前置实验与结果（2026-12-03）

**依据：** R0.4/T0.16/A0.15，HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7` / `feature/0.1.8`。用户在第十二轮后明确提出使用 AGY 其他模型验证。沿用已配置 GEMINI_API_KEY 与现有正常网络路径，仅在全新独立私有 session/operation 中测试不同模型、无害自有 Skill、明确精确单次读取授权；不复用旧 unknown、不暗中在已有 operation 中换人、不修改生产、日常数据/凭据或原型。见 [冻结输入](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/input/SHA256.txt)、[轮次](../验收/并行测试/轮次/M17-T16-20261203T020456Z-1rrvgqij/轮次记录.json)、[总清单](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/manifest.json)。

## 1. AGY 替代模型实测（E05/A11/A22/A27）

根据 R12 实际官方目录与 native catalogue 的交集，选择此前未尝试的模型。每一个验证都是新的 operation/session/唯一 private Skill 与随机 marker；先看真实 native 模型目录及官方认证 exact GET，确认可用 offering，再发一次真实模型 prompt。严格只允许本次拥有者、明确当前 session、确切文件/path/hash 的原生 `read_file` 单次批准，其他拒绝；R12 的 11 项离线精确谓词先核，不能替代真实 permission request。每组实际进程按精确 birth/group 核实停止再进入下一模型，禁止旧 attempt 的未知重发；阳性后立即停止。

| 新独立模型 | 真实结果 | 判定 |
| --- | --- | --- |
| Gemini 3.6 Flash | native/官方 exact catalogue 200；单次新 prompt，120秒无 permission/tool/marker/terminal/usage；private journal 3次503 | unknown，不重发 |
| Gemini 4 Carbon | native end_turn，但模型消息明确 provider 429 free-tier quota limit0、journal 429；无权限请求、读取、marker、真实 usage | 明确错误，不算成功 |
| Gemini 4 Argon | native end_turn，但消息明确 provider 404 model no longer available to new users、journal404；无 grant/marker/usage | 明确错误，不算成功 |
| **Gemini 4 Hydrogen** | native/官方目录成功，实际私有 Skill 读取请求，单次允许，同一 tool 完成，根据 Skill 真实返回 marker，native end_turn+usage | **真实正向链通过** |

以上四个不同模型各一次 native user prompt；无历史未知重试。不会因为 ACP 提示 end_turn 就凭空将 Carbon 或 Argon 的供应方错误记成通过。完整原始事实见 [AGY 组交付](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/agy-alternatives/README.md)、四组 actual response/ACP 和 manifest。

## 2. Hydrogen 完整成功链

真实配置：`gemini-4-hydrogen`，实际原生 model selector 回执、官方 exact catalogue 对应；当前该配置默认 low（非声称另外发过 effort RPC）。独立新 session `087d03f4-4042-4740-bb2b-0ec8d3320be1` 的原生 toolCallId `call_15590724236812630587`：

| 必要判据 | 实际原件 |
| --- | --- |
| 私有 Skill 内容与身份 | 新独名 Skill、实际 native catalogue 命中；冻结 SKILL.md SHA256 与重建字节一致。唯一 marker 只在该私有内容，不在发送的 slash prompt |
| 实际权限请求 | session/request_permission 到达，tool 为 read_file、kind=read，args/rawInput/locations 路径完全相同且仅本次私有 SKILL.md |
| 单次明确授权 | 本次测试授权仅该确切 read；选择原生 allow_once 对应 optionId=allow，原实际 RPC 回应 selected，恰好一个 grant，非扩大权限 |
| 真实读取结果 | 同一 toolCallId 的 actual states: in_progress → pending → in_progress → **completed**，无其他工具 |
| 模型真实消费 | 原生 assistant_message_chunk 拼接实际返回与 Skill 内随机 marker **精确一致**，不是 prompt 中复制的文本 |
| 真终态与用量 | 同一 primitive prompt RPC 实际 `stopReason=end_turn`，usage input12,478、output254（thought143）、cachedRead7,965、cachedWrite0、total20,697；不是账单 |
| 清场 | 原生本次 journal 无失败信号，四次实际 native root 准确组均 stopped/[]，私有 runtime 删除；无日常文件/凭据读取或写入 |

独立验证者从实际资料两次离线复核结果逐字节一致，archive 再回放；协调者另写只读核验脚本再从实际 ACP、决策、独立 session/operation、Skill fixture SHA、同 ID 状态和终态复核三次（含归档后重放），结果字节完全相同。见 [Hydrogen 原始报告](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/agy-alternatives/attempt-004/result.json)、[净化原始 ACP](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/agy-alternatives/attempt-004/acp-sanitized.json)、[独立核验结果](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/audit/positive-chain-002.json)。

**此前待证明的 AGY 正向 Skill 加载/单次权限/实际读取/模型消费/终态已获得一项真实原生正例。** 这是该执行器在这个可用配置下的实际能力证据，不是所有 AGY 模型或全部 Skill/正式宿主权限集成通过。R11 拒绝路径和 R12/R13 其他失败/unknown 原样保留。

## 3. 严格身份与正式边界仍分开

Hydrogen 实际 native 选择及终态不自动得到独立 upstream canonical identity。协调者用同一已配置 Key 对官方直连 Hydrogen 单独诊断（此前没有该模型直接生成），真实 exact catalogue HTTP200/TLS verify0；一次独立生成请求工具返回 curl exit35 / SSL verify1 / HTTP0、无实际响应 ID/modelVersion，不能判断供应方是否接受或生成、未重发。该 probe 不绑定上述 native 成功 operation，严格双模型 proof 仍未通过，不降低 R0.4 的硬策略。[原件](../验收/证据/并行测试/M17-T16-20261203T020456Z-1rrvgqij/audit/official-hydrogen/generation-receipt.json)。

R0.4/P0.5 业务与原型规则不变；T0.17/A0.16 更新 AGY 前置判据的实际结果。正式配置信号/模型真可用性、所有 Skill/角色、权限链、宿主调度/数据迁移/打包App 仍须正式开发后实际验收。正式 A 通过0；不冒称实际供应方底层权重、真实账单或应用发布。
