# D35 Antigravity 1.5.24 / Neon 原生上下文专项：证据入口

[唯一实验报告](../../../技研/前置实验与结果_D35_20261205.md)（开发前研究，非正式 A091/B071 验收）。文件为 **真实隔离样例** 的有限脱敏协议记录和结构事实；原生 HOME、数据库原件、完整模型请求/响应、网关密钥与隐藏推理不入库。所有角色、合同、数量和资料均为本轮合成测试。

## 证据索引

| 组 | 关键入口 | 含义 |
| --- | --- | --- |
| 环境与网络 | [CLI 版本](preflight/__version.txt)、[ACP help](preflight/acp___help.txt)、[网络前置](preflight/network.json)、[配置端精确模型目录](preflight/hub-catalog.json) | 本机实际 1.5.24、已配置 Model Hub 的 Neon ID；不证明模型物理权重或所有业务 |
| 原生系统通道与手动压缩 | [summary](manual-meta/evidence/summary.json)、[ACP 事件](manual-meta/evidence/first/native-events.json)、[turns](manual-meta/evidence/turns.json)、[wire 结构](manual-meta/evidence/observer-progress.json)、[native DB 事实](manual-meta/evidence/native-db-facts.json) | 完整系统 append、实际真实压缩 checkpoint、后续真实评审；DB 结构数值按当前版本人工压缩对照解读，非公开枚举 |
| 原会话恢复 | [原配置漂移阻断](manual-meta/evidence/resumed/native-events.json)、[受控恢复](manual-meta/resume-followup/summary.json)、[ACP 事件](manual-meta/resume-followup/native-events.json)、[wire](manual-meta/resume-followup/observer-progress.json) | 真实默认模型/档位/模式漂移；同 session 重设，当前版本正确且新旧 append 共存；未重发已知/未知原工作 |
| native 自动压缩尝试 | [24k 阈值样例](auto-meta/evidence/summary.json)、[初版 DB](auto-meta/evidence/native-db-facts-before-followup.json)、[新任务续接（冻结配置重设）](auto-meta/followup-r1/summary.json)、[宿主动作之前 DB](auto-meta/evidence/native-db-facts-before-host-proactive.json) | 多个真实工作成功且观测用量越阈值，无真实 checkpoint；保留初次默认配置漂移阻断 |
| 同轮读取 | [16k 样例](auto-tool/evidence/summary.json)、[ACP](auto-tool/evidence/native-events.json)、[fixture](auto-tool/evidence/fixture-facts.json)、[DB](auto-tool/evidence/native-db-facts.json) | 受控只读合成文件一次并真实回执成功，无真实自动 checkpoint |
| 更低阈值独立复验 | [12K 样例](auto-tool-strong/evidence/summary.json)、[turns](auto-tool-strong/evidence/turns.json)、[wire](auto-tool-strong/evidence/observer-progress.json) | 暖身真实超时未知，未发评审或重发原工作。独立网络/终态阻塞保留 |
| 零生成阈值检查 | [独立 CLI 登录引导](threshold-display-r1/evidence/display-facts.json)、[provider 选择及 onboarding](threshold-display-r2/evidence/display-facts.json)、[headless](threshold-headless/evidence/display-facts.json) | 未完成交互面板且未代接受条款；headless 不显示 active override，0 实际生成；无 ACP active threshold 实证 |
| 宿主自动主动触发 | [Host 补验](auto-meta/host-proactive/summary.json)、[ACP 同一 prompt](auto-meta/host-proactive/native-events.json)、[wire](auto-meta/host-proactive/observer-progress.json)、[最终 DB 事实](auto-meta/evidence/native-db-facts.json) | 基于实际上一轮用量且已知终态，由宿主选择原生 compact-and-continue；与 native 自主自动事件分开 |

- [验证脚本](verify-evidence.py)、[验证 JSON](verification.json) 和 [证据 SHA-256 清单](manifest.sha256)：在本目录调用 `python3 verify-evidence.py`，离线核对真实会话 ID、配置、原生能力、请求完整 append、指令来源、压缩结构前后、实际结构化成果、读取一次及负例。不调用任何模型或工具，不需要密钥。
- 实际试验脚本保留输入生成、隔离/观察器、具体 native API/超时和原件归档方法。它们需本机安装版本、已配置的合法供应商和明确单独的实际调用授权；不在此目录直接执行（在新私有临时根运行，避免覆盖证据）。`probe-base.py` 为 D34 基础夹具；`*-v1.py`、`*-v2.py` 为曾执行的旧驱动/前置失败版本，非当前推荐。首个阈值 TUI 前置因观察器缺 append-map 帧文件启动退出，未发模型请求；修正后才执行后续独立零生成前置。
- 每个 `observer-progress.json` 含流终结/HTTP/真实目标/完整角色 append 比对/历史条目数，不保存原始网络请求或授权；实际 native 可能发辅助轻量模型请求或运输重试，不把它们计为目标 Neon 主评审，也不作为 D33 的模型切换。`native-events.json` 的明确隐藏 reasoning event 已删内容并标记；没有原始 native 日志、会话 DB、用户资料或密钥。Native DB 摘要为私有会话结构、payload SHA 及合成/压缩关键词布尔值。
