# R14 跨执行器真实同一 Session 双 Skill 组合消费

本组承接 R11 Claude 单研究适配 Skill 实际消费、R13 AGY Hydrogen 单 Skill 正向凭据与本轮冻结两源码/合同。分别使用实际已配置 native Claude Code / AGY 两路，在各自新建隔离 HOME、全新 synthetic project 和原生 session，**每个执行器只发一个新的 user prompt**，成功后停止。真实生成内部可能多次 provider 请求；不以一次 user prompt 冒称只一次 provider 请求。无旧操作重发、无生产代码/安装/真实项目/用户数据的改动。用户本阶段已授权实际配置/真实模型。具体密钥仅在现有配置环境与隔离子进程间运行时传递，不访问或输出密钥文件、值、日常会话或账号。无外部 tracker、写操作或脱离本组的 native tool。

两件来源均为 R11 已独立实际公开 exact Matt commit fe3b143d813e0d9f0b22531e4e4c5f239745d643，grilling + domain-modeling；来源完整 bytes/包树/许可 pin 和本轮原始 inventory 均校验，实际适配仅保留已核原则：决策依赖 frontier、事实和决定区分、未决不替用户确认、精确领域词汇与实体/事件边界。适配正文由本组新写、保留 MIT LICENSE 与源 NOTICE，**不执行原第三方指令、不引入 raw 子 Agent/外部调用、不宣告正式官方分发包**。两执行器各使用独立 Skill 名、独立内容 marker，实际 user prompt 无任一 marker。

## 合成业务合同和独立判据

社区房间预约：Reservation=用户已确认预约；TimeSlot=时段可用性而非预约；Cancellation=终止 Reservation 的事件；D-BOOKING-START 已确认，Q-LATE-WINDOW 尚未确认且依赖 D-BOOKING-START。模型输出验证与固定测试 oracle：
- 已确认/未确认分别进入结构化 settled/open，Q-LATE-WINDOW 依赖正确，不假装业务决定已裁定。实际两路都提出 24 小时，仅候选建议，明确未确认，不是 WillYou 产品默认值。
- 结构化 glossary 恰含 Reservation/booking、TimeSlot/availability、Cancellation/event，仍记录相同 unresolved decision ID，不偷加实施细节。
- 两个真实 native Skill 的各自私有随机 marker 分别精确在最终 assistant JSON 的对应字段出现，无 marker 输入。必须同时观察真正 Skill 工具结果或受控 read 的完成回执、原生终态和实际产物，而非只看 native catalogue。

## 真实结果：两路均正向

| 实测 | Claude Code | AGY |
|---|---|---|
| native version | 2.1.334 | Antigravity ACP Server 1.5.14 / ACP v1 |
| 实际 configured/model receipt | deepseek-flash；已知 R11 DeepSeek Anthropic compat 路径 | gemini-4-hydrogen，实际原生 auth gemini-api-key 与模型选择 config receipt；配置后默认 thought_level low |
| 新唯一原生 session | fb3dd953-3cba-40bf-9f91-52c8855b9c45 | 4c2b0c6e-b68d-4af7-895f-a11fa3b863ec |
| native 真实目录 | plugin validate 精确 provides 两 Skill；inline plugin list；实际 native init skills+slash_commands 含两精确名称 | 实际 available_commands_update 含两个独立原生 Skill 名 |
| 实际能力限制 | --tools Skill，--allowedTools 仅两个 exact Skill(plugin:name)，dontAsk/permission-prompts none，restricted/strict-mcp；实际 tools=[Skill]、mcp=[] | 原生 sandbox，mcp=[]，宿主 receipt guard 仅两 hash 冻结 own Skill read_file 允许各一次，任何其他未知路径、tool、session、请求或重复 grant 取消；14 个 prior actual permission shape 的离线边界预检 |
| 真实完成 | Skill(m17-pair-1ee4a7a5:clarify) call_00_HHii79RcMT5W6p2fC7Yp6873 与 Skill(m17-pair-1ee4a7a5:domain) call_01_IJ1GZztDXkAEkfNrrv4T4571，各自对应且唯一 native tool_result、无 error；无其它 tool use | m17-clarify-f3aa9b27 call_17009284175032420063 和 m17-domain-f3aa9b27 call_17009284175032419122，各一次实际 exact path allow_once，实际同 ID 状态 in_progress→pending→in_progress→completed，全路径一致；无其它权限请求/工具 |
| 真实双 Skill 消费、客观产物 | 双 marker + 固定决策依赖与 glossary 正确；独立 verifier 检查 | 双 marker + 同上正确；独立 verifier 检查 |
| 真实终态 | success, non-error, end_turn, native exit0；native num_turns=5（一次 user prompt 包含两 Skill tool loop） | actual session/prompt end_turn，自报原生 token usage |
| 真实 native usage | input 4380, output 1029, thinking 688, cache_read 3840，estimated total_cost_usd 0.049545（native costBasis unknown，实际 stderr warning unrecognized_model deepseek-flash 保留） | input13243/output1049/thought506/cacheRead8105/cacheWrite0/total22397；context usage separately |
| 独立清理 | PID25906 / birth darwin-proc-v1:1796269110:655627 原生 group stopped []；fixture 不变，私有 runtime 删 | PID27675 / birth darwin-proc-v1:1796269230:656056 原生 group stopped []；fixture 不变，私有 runtime 删 |

Claude 并非用“同一 Slash prompt 文字有两个名字”冒充执行，原生实际 Skill tool_use/tool_result 两套回执且精确 marker；它不提供 AGY 式 host read_file 事件，按各自实际协议深度取证。AGY 两次受控读取完成都发生在同一新 native session/prompt，不能用之前 R13 的单 read 凭据代替。离线 preflight 仅约束本组授权判定，不当实际权限执行证明。两路提供模型配置、身份与报告用量证据，并非严格物理模型 identity、跨模型身份独立性或实际账单保证。

## 证据及未证边界

- claude-001/ 与 agy-001/ 内为完整自编适配 Skill 文本、LICENSE/NOTICE、合成输入、prompt、冻结 hash、原生 CLI/ACP 实际 sanitized receipts、精确 native process identity/cleanup、实际结果、secret scan、脚本和退出码。原生 Claude 内部 thinking/signature 正文不归档，只留必要计量/摘要；AGY 私有 journal 只留必要字段，原始数据库不复制。
- 原始模型路径附加真实 R11/R13/source-contract manifests 全复核，记录实际源 pin。两次逐字节相同的 offline verify 从真实原生 receipts 重新关联两个名字/tool IDs/results、双 marker/未置 prompt、决策/glossary、终态、当前模型配置和 scope；再次 replay-offline.sh 不调用模型。
- 每路实际 prompt 不超过一次，无模型重发；两根已确认 group 当前重新验证 stopped/[]，本次造成的私有 runtime 均清除，证据保留。不把 native selected loading 等同所有其他 native Skill 不可见，不冒称真实 M17 宿主、正式全部组合、正式权限/回归、业务交付验收或底层严格模型身份闭合。
