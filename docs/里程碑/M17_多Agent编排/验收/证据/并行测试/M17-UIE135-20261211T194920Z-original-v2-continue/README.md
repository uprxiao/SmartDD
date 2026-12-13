# M17-A085 原 Work 返工与同会话 V2

2026-12-12（UTC+8），feature/0.1.8，提交 8acea80a7f27a85499dd20c9b18f88c815c0c067，沿用已验签名 macOS arm64 实包，ASAR 375a185be547694c5b91ec8c82f327944550b9e5018180d348fd01c977d6ef7b。同一隔离 Work、HOME 和 userData 实际冷启动，通过「继续」按钮恢复。执行器为实际 Claude CLI 2.1.334，模型响应为本机确定性夹具。只计实际 App、原生执行器及宿主业务证据。 [上轮 V1、原审核和下游读取](../M17-UIE134-20261211T194038Z-native-artifact-review/README.md)

第一次继续先完成同 Work 的独立 Z，再由 audit 读原 Y 并登记冻结条件的明确 FAIL。原负责人使用实际 audit 失败证据向原作者申请返工。X 提交 V2 后，原审核者对新封存版本独立出具 PASS。夹具因误用整段历史的 512 条消息上限，在累计 514 条时停止。保留原来已完成的七次尝试，闭库核实 Y2 尚未发行。用同长度历史和超限的活动视窗验证夹具修正。 [中间留证](A085/attempt-001/intermediate-result.json)

再次打开原 Work 后，只通过第二次明确「继续」启动尚未发行的 Y2。Y 沿用原 Task、binding 和 Claude 原生 session，新 Run 及宿主 Turn 均与 V1 分开，generation 由 1 到 2。Y2 从固定宿主入口完整读取 X V2 的 2,251 字节并提交新成果，原 Y1 记录已被宿主标记输入过期。独立闭库对账核实 X/Y 两版和独立 Z 原件的长度及 SHA-256。两次独审均保留各自确切目标版本。两次「继续」都有独立回执，仍属原 Work 及原启动收据。 [同会话、读取证据及闭库对账](A085/attempt-002/closed-original-v2-binding-verification.json)

第二次驱动末尾的断言误把 Claude SDK 的进程内回合序号视作全局唯一。闭库按各自 Run、宿主 Turn、binding、实际原生 session 和 generation 对齐，核明三位复用原会话并各执行新回合。另开只读查看批次，在真实成果页切换 Y 当前 V2、历史 V1 和独立 Z。查看时原 Work 等待继续，尝试仍为八次，未再次派发。所有本轮 App 正常退出。 [Y 当前 V2](A085/attempt-002/actual-y-v2-current.png) · [Y 历史 V1](A085/attempt-002/actual-y-v1-retained.png) · [独立 Z](A085/attempt-002/actual-independent-z-retained.png)

A085 保持部分通过。正式真实供应商配置和原 Git／模板异常矩阵仍需在各自层级验收。A040 可复用本轮的版本失效、Y 更新和独立 Z 证据，原 F1/F2 软件实际集成、活动旧下游及旧 PASS 交付拒绝仍按其原判据执行。本轮新增完整通过 0 条。
