# DEV-03B 交接、产物、原生收据及确定性质量门

2026-12-07，macOS arm64 隔离源码（不是实际 App）。基准 e62c1a7f1、R1.0/T2.0/A2.0、未更改 B0.12。源基线使用 DEV-00 原型 overlay 与 [最终 56 个路径 SHA](staged-source-files.json)、[相对于 HEAD 的可恢复 patch](DEV03B-source.patch.txt)，本轮实际暂存与独立源码字节完全一致；[归档清单](archive-manifest.json) 保留实际原报告和去 ANSI/本机路径归一化哈希。

- 0048 真实 7 表与私有文件字节：attempt 原稳定身份、handoff 精确输入和 MD 模板、成果当前与历史版本、实际操作多观察单原 ID、独立复核分维度、实际结果接收/消费。所有变化由实际来源和不可变原键/事务触发，无 UI 标绿/手工跳过门禁。逻辑交接/产物相对路径映射宿主私有 owner 文件域，未向原生 Agent 全量暴露根。
- 先有已持久交接原键，之后才允许实际 M14 原受理；未知只查原键，重复不能授权再次发行；续接必须真实同原子任务/有效证据。复核前置区分独立核查与普通下游，M14 结束不等于成果/专业判决/Gate/交付；复核 FAIL、BLOCKED、PASS、NOT_REQUIRED、旧版与缺证不混。连续四轮不同当版明确业务失败阻止第五轮自动返工；BLOCKED 可在真实合法恢复凭据及同目标下复验，不消耗明确业务失败次数。普通 Bug 仅四项实际事实可适用默认 OFF。
- 实际 SQLite/file/AgentStore 行、原例和状态逻辑已验证。正向派发、收尾、原 M14 委派/尝试行、当前角色及实际工具证据通过明确 synthetic host/运输夹具，非真实 CLI/provider/ACL/资格/预算/物理 drain。生产默认真实运行能力未证继续 fail-closed，后续 DEV-04/05/06/07 实际运行/绑定/系统/界面。现有原生工具桥与新准入仍待接入，不因底座通过宣称正式执行完成。

| 运行 | 实际证据 |
| --- | --- |
| 私有准备 | exit 0；[初测 97/97](initial/vitest.json)，不重复计入 |
| Agent A | [231/231](A/result.json)，plan 18（11 旧＋7 新交接/Gate/结果）、work-launch 29、config 9、team 10、项目资源 27、AgentTask 138 |
| Agent B | [84/84](B/result.json)（7 文件：迁移/项目/工作台） |
| 邮件迁移复验 | [选中 2/2](mail-migration/result.json)，130 按 filter 未执行；仅本机 synthetic SMTP 无真实外部邮件 |
| 类型检查 | [node/web exit 0](typecheck.exit) |

本小单元选中 **317/317**（231＋84＋2），前置、过滤项不重复计；两测试执行者已 wait 退出并释放本轮资源。真实运行完整层级仍待后续正式验收。
