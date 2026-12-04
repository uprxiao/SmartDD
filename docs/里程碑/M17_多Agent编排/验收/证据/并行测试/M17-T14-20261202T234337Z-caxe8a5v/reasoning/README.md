# M17-T14 R11 REASONING：真实配置同模型独立会话、档位与续回

依据冻结 R0.4/T0.14/A0.13/R10 摘要、HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`；冻结输入逐项 SHA 通过。依据 R0.4 D05 当前用户授权的隔离真实模型必要验证；**本次真实模型回合 3、完成 3、无探针重试**。未启动其他 Agent、未做生产开发、用户日常任务/账号数据/凭据文件、业务项目或外部发布。仅已配置且 R6 曾实际成功的相同测试路由 `gpt-6.1-sol` / `m17_research` / 已配置 Responses endpoint；R6 command/result 与原归档清单 SHA 对齐。实际本机 native codex-cli 0.171.0，binary SHA 固定。仅从当前既有环境继承 `RJMODEL_API_KEY` 注入隔离子进程 `OPENAI_API_KEY`，不读取任何凭据文件、不记录密钥值、清理隔离 HOME/CODEX_HOME。

实际原生 app-server stdio JSON-RPC（非模拟），三个实际模型提示只包含极小合成算式和私有随机 marker，目录为空，模型工具 readOnly/never/networkAccess=false，hooks/plugins/remote_plugin/analytics 关闭。所有客户端请求明确拒绝，不批准任何权限；实际观察到的 item 类型只 userMessage/agentMessage 或 reasoning，无工具项。此处 native 模型工具的 networkAccess=false 不等于宿主模型 provider 传输被禁，否则无法真实调用。只用该已配置 provider 路由；不是 OS 全网络隔离试验，也不声称原生工具在所有条件下不能执行。保存实际原生 metadata、逐 turn receipt、已净化原 RPC（可识别 client action 全拒，必要 reasoning 摘要仅 shape/hash）、真实时序和使用量；不入库原始私有 rollout 文件。

## 1. 实际 native catalogue & 档位适配

attempt-001 实际 `model/list` 返回该配置 alias 的 native model metadata，supportedReasoningEfforts 为 low(default)、medium、high、xhigh、max、ultra。初版无条件把所有档位作为纯推理等级，遇到未纳入排序的 ultra 保守停止，**0 model prompts**，实际 native 过程正常退出，保留。实际 ultra description 明确包含 automatic task delegation；此次目标和分工禁止扩员，所以不启用、不把它当纯推理标尺。完善候选受限排序并重新执行只读 native catalogue（不是重试未知模型 effect），仍获得相同可用 metadata。

在同一个 native reported model 中，本候选仅选 low、medium、high、xhigh、max（顺序结合实际原生描述，与其他模型无可比标尺）；ultra 不在此次可选集合。worker 取实际默认 low，reviewer 取当前不含自动委派的最高 max，满足 R0.4 候选 reviewer >= worker。未证明此顺序是 provider canonical 能力/严格物理身份；native model/list 为客户端/原生报告，不等同独立 provider 签发。单一档位时双方相同逻辑仍是产品规则，未真实验证另一单档模型。

## 2. 三个真实 native 回合与证据

| 角色/回合 | 实际 identity 和 scope | submitted/native thread/持久 rollout 中的档位 | native last receipt | elapsed ms / terminal |
|---|---|---|---|---|
| Worker | 独立 session A、新 HOME/CODEX_HOME，native thread/start；实际算出 (37×4)-23=125，带 worker marker | low/low/low | total 10933，input 10914，output 19，reasoning 0 | 3888 / completed |
| Reviewer | 不同 native session B、私有 home（同 configured alias），单独初始 prompt 只给合成表达式和 review marker，无 worker marker/答案；独立得 125 | max/max/max | total 10994，input 10910，output 84，reasoning 62 | 4797 / completed |
| Worker 续回 | A 正常 close 后，实际同私有 CODEX_HOME 新 native 进程，用旧真实 ID `thread/resume`，new turn ID；不把原 marker 再放进新 prompt，实际正确回忆并得126 | low/low/low | total last 11018，input 11000，output 18，reasoning 0；thread cumulative 21951 | 3927 / completed |

所有三个 turn 真实 `turn/start` 收到各独立 ID，与实际 `turn/completed`/usage ThreadId+TurnId 精确匹配；原生 thread/start/resume 顶层和 thread metadata 都回报配置的 same alias/provider/effort，持久 rollout `turn_context` 也对应实际同 turn model/effort。没有任何 client/tool action 获批。三个精确预期输出都匹配。A 与 B 的实际 native ID 和 private state home 不同，B 输入未包含 A 结果；**证明本次同配置 alias 的独立 native session/提交档位及原生回报一致，不证明真实独立评审质量、provider 物理模型身份或供应商内部 effective reasoning grade**。max 的 reasoningOutputTokens=62、low=0 是这三次实际回执，不据此推断固定/普遍等级、成本、速度或独立身份。

使用量不重复累计 thread total：按各 turn 的实际 last receipt 加总 **32945 total tokens、32824 input、121 output、62 reasoning output、10911 cachedInputTokens、21904 cacheWriteInputTokens**；sum three turn elapsed 12612 ms（非整体壁钟，不是性能可比基准）。native 是报告 usage，不能冒充 provider 账单/实际美元、硬成本额度或真实严格身份。没有固定次数预算假设或盲目重发，实际客户端内部重试情况未独立证实。

## 3. R10 空 thread 与 R11 有完成回执例子的区别

R10 actual host/driver 的零 turn empty session 启动虽登记 thread 历史 ID，但真实 rollout 不存在，关闭后默认 goal/get 与 native resume 拒绝。此轮 A 真实完成一个 turn 并取得 usage、native exit receipt 后，private rollout 文件真实存在，有第一 turn_context 及精确合成用户/助手 marker；随后实际 native `thread/resume` 返回 A 的旧 ID，第二 turn 提示没有旧 marker却获得正确 marker 与答案，退出后同 exact rollout path 有两个真实 turn_context、hash 改变，两个 distinct native turn IDs。先验实际完成+持久存在才尝试续回，非盲目恢复未知。该结果补足 **已完成、原生可持久化上下文**的一条另行真实 native 路径。不推翻 R10 空 thread 的失败，不证明真实生产 AgentRunService/M17 role digest 绑定/中断/未知／恢复状态机已接好，也未在复用角色变化时真的运行继任模型。

## 4. 证据纪律、清理和未决

- attempt-001: native 目录 preflight blocked（0 prompt）；保留原代码、receipt、退出。attempt-002: 明确排除超界 automatic delegation后，目录读取通过，3 个必要真实模型回合完成，不重复花费再跑相同模型。
- 逐项 fact 由 `receipt-summary.json` 从原净化 RPC、每 turn receipt、实际私有 rollout facts 独立复核：原生同 ID、不同 ID、effort 三路一致、marker 回忆、usage 无重复累计均通过。 `rpc-boundaries.json` 与 `secret-audit.json` 保存后验方法/凭据检查；无密钥值打印或保存。没有原始 user 日常数据。
- 5 个真实 native root（两次 model catalogue、worker、reviewer、续回）独立精确身份已停止，实际 handle exit=0、owned group stopped/empty，后验 MacProcessIdentityReader 批量核实各 birth stopped；不推论任意 terminal session 全后代。隔离 runtime/CODEX_HOME 与 raw rollout 清除；不操作日常进程/原用户凭据。
- 仍需真实独立物理模型身份/供应商 authority、有效真实推理等级、严格 cross-model 和真实成本预算；不同模型 native grade 不可比较。D04/D05 是用户已经确认的原则/技术研究授权，不转化为产品已实现/正式验收或发布。正式 M17 通过仍 0。
