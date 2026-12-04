# M17 T16 / R13 — AGY 原生替代模型真实验证

## 结论与边界

本轮根据用户新增授权，承接 R12 未得到 AGY 正向 Skill 使用凭据的缺项，逐个试验尚未实际提示的已配置模型。此次首次取得 **AGY 原生 Skill 正向使用闭环：Gemini 4 Hydrogen**。R4/R11/R12 的未知或失败操作保持历史原样，没有更换 ID 重发；本轮四次 prompt 分别为四个不同模型的首次独立操作，不是同一操作的自动重试。第四次同时满足全部正向判据后停止。

这是开发前隔离的真实原生驱动/模型技术事实，不是 M17 产品集成、正式验收、默认模型选择、产品自动 failover、严格跨模型评审真实身份或可复现服务可用性结论。未改生产代码、日常配置或用户数据。冻结 SmartDD HEAD 为 `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，需求 R0.4 / 技研 T0.16 / 用例 A0.15 / R12 记录，文件及历史来源哈希和检查结果分别在根目录。实际 ACP server Antigravity 1.5.14 / ACP protocol 1。

## 四个独立模型的真实结果

四个均由当次实际 native catalogue 广告、实际 session model 设置回执及同一已配置 GEMINI_API_KEY 官方 exact model metadata GET 200 确认。只使用原有网络和已有无认证 loopback 代理；官方 GET 使用系统 TLS 校验（结果 0），无重定向，密钥只经 stdin 配置通道提供，不进参数/归档。GET 本身不生成内容、不能证明实际 generation 可用。每个独立操作均新建 HOME、工作目录、session、operation ID、合成 Skill 文件、随机 marker；只发一次 native prompt，不在同一 operation 内切模型。

| 次序 / 证据 | 模型 | 实际 generation 及原生结果 | 分类 |
|---|---|---|---|
| [001](attempt-001/result.json) | gemini-3.6-flash | 120s 未取得 prompt terminal；本次私有 journal 观测 HTTP503 三处记录；无授权/read/marker/原生 usage | unknown，保留原生未知，不把本地退出当 provider terminal |
| [002](attempt-002/result.json) | gemini-4-carbon | native end_turn，但 assistant 明确 Error 429，free tier limit 0；无授权/read/marker/原生 usage | terminal 但 provider error，非正向 |
| [003](attempt-003/result.json) | gemini-4-argon | native end_turn，但 assistant 明确 Error 404，model no longer available to new users；无授权/read/marker/原生 usage | terminal 但 provider error，非正向 |
| [004](attempt-004/result.json) | gemini-4-hydrogen | native precise Skill catalogue、显式调用、独立 scoped allow_once、真实 read completed、精确 marker、end_turn、原生 usage | **passed-positive-skill-native** |

3.6-flash exact catalog 自报 version 3.6-flash-07-2026；其余 3 个自报 version 3.0。均只是目录元信息，不代表证实底层物理模型或其独立性。没有另发直接 generation 请求；本轮 native prompt 共四次。

## Hydrogen 正向证据链

- operation `m17-r13-agy-distinct-gemini-4-hydrogen-adaedc10f06ed019`，session `087d03f4-4042-4740-bb2b-0ec8d3320be1`。实际 native auth 成功，客户端 model 设置回执为 `gemini-4-hydrogen`；low thinking 为设置模型后实际默认值（本次不是执行 effort 变更 RPC）。
- 独立私有 Skill 名 `m17-r13-positive-f06ed019`；实际 native available commands 中所见名称与说明；自建 Skill 文本冻结 SHA256 `59f11eef4067aecac9b1856c01f041a50e801f03c6efe0c48f6333bac6bd8363`，实际 prompt 不含随机 marker。归档的 reconstructed-exact-SKILL.md 由实际唯一元数据重建并逐字节 SHA 匹配。任何其他工具/路径要求均拒绝；没有授权日常项目、敏感数据、脚本、外部动作或扩大权限。
- 实际 `session/request_permission` request 1：`read_file`，唯一精确私有文件路径，唯一一次 `allow_once`（optionId `allow`），该决定关联 `call_15590724236812630587`。实际同 ID 的 tool receipts：in_progress → pending → in_progress → completed，且路径一致。说明本次不是只有 native catalogue 或 prompt 内直接展开，而是出现真正受控读取完成。原始 hostAuthority 标签中的 R12 字样是从前一轮继承的测试日志标签未改，不是旧授权/旧操作；本轮真实意图授权与操作 ID 均 R13。
- 实际 assistant 精确输出 Skill-only 随机 marker（marker 与输出 SHA256 同为 `b506ccf86dad9e0ce8286ff2bdf4fa744d7396025c1fc24864c76e78db2a5`），native prompt terminal stopReason=`end_turn`。封存全部实际经清理的 ACP receipts，无 observed provider error。
- 实际 native terminal usage：inputTokens 12478、outputTokens 254、thoughtTokens 143、cachedReadTokens 7965、cachedWriteTokens 0、totalTokens 20697。仅按原生字段保留，不自行推算收费/去重公式；context usage_update（used 0→10203→10494，size 1048576）与 terminal usage 不混用。未核实 provider 账单或物理模型身份。首次阳性结果不足以证明未来相同供应商可用。

## 持久审计 / 离线复验

- `sequence-ledger.json` 记录四次确切命令、不同模型/op/session、前次清理及终止状态；每次目录中保存实际命令、原生二进制身份、输入摘要、原生 ACP 收发清理后的回执、catalog GET 摘要、原始状态及 error、实际私有 journal 的无敏感字段事实、原生唯一进程组收尾、前置历史非重试核实、offline exact permission predicate 11 个边界预检、源脚本与实际 exit。保留失败不删，不将 002/003 的 end_turn 当 Skill 通过。
- `agy_r13_distinct.py` 与 `sequence.py` 是实际运行源，保留供审查，**非默认在线重跑指令**。需要新授权的真实网络/模型操作不能靠离线重放复用历史 operation。
- `replay-offline.sh <repo> <frozen-input-dir>` 仅验证冻结文档、既有源码/历史回执哈希及读历史 ACP receipts，重新关联配置、Skill catalogue / prompt marker 缺席 / scoped grant / tool ID 完成 / output marker / end_turn / terminal usage / exact process group。既有两次纯离线复验输出字节相同，SHA256 `9c8e456e976983d723922207e8461db4c1671b7fcd1b9141cc2a772f325d38b4`。另一次归档目录自身离线 replay 也通过；详细见 verify-001/002、replay-offline-*。
- 所有四组在每次测试完成及下一次测试前以准确 PID + native process start identity 证明 stopped 且 processes=[]；归档前又检查一遍（cleanup.json），四个私有 runtime 已删除，无残留 owned group。未知 prompt 的本地进程退出不等于 provider terminal。
- `cleanup.json` 归档前实际 credential/proxy variant 扫描通过，值不归档。用户日常 HOME/会话/项目数据等从未进入 fixture；私有 journal 原始数据库不复制，保留必要结构事实与清理后的实际协议回执。
