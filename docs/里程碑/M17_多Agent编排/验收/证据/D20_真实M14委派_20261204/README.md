# D20 真实 M14 委派实验与补验证据

需求基线 M17 R0.14、M18 R0.11。 [技术报告](../../../技研/前置实验与结果_D20_20261204.md)；[可读实验及复验脚本](../../../技研/实验/D20/)；[独立证据对账](verified-summary.json)；[证据 SHA256](SHA256SUMS.txt)；[生产代码与原生工具基线](provenance.json)。

| 证据 | 内容与边界 |
| --- | --- |
| [main](main/) | 主实验：实际负责人3项委派、5个负例、稳定实例排队、3个真实系统复核、10组业务测试及原交付工具回执。首次驱动提前关闭造成最终轮 failed、两通知 accepted，完整保留；[原结果](main/evidence/result.json)、[M14数据对账](main/evidence/ledger.json)、[native 身份](main/evidence/native-identity.json)、[原驱动快照](main/harness/)。 |
| [repair](repair/) | 定向纠错：错输入摘要→真实拒绝→同 ticket 自主正确交接，提前交付拒绝，独立复核、7组测试、最终轮 completed/队列0；[结果](repair/evidence/result.json)、[工具调用](repair/evidence/calls.json)、[native 身份](repair/evidence/native-identity.json)、[修正驱动快照](repair/harness/)。 |
| [restart-native](restart-native/) | 真原生执行已有模型输出中断宿主，新进程重开 SQLite. 第一个原轮 unknown、第二个停在 accepted、恢复后0启动/重发；[现场](restart-native/crash-seam.json)、[恢复](restart-native/restore-result.json)、[进程排空](restart-native/native-cleanup.json)、[身份](restart-native/native-identity.json)，故意崩溃红和恢复绿为单独文本证据。 |
| [resume-main](resume-main/) | 原主工作、原 native binding 重开：原两条通知和新明确继续3轮 completed、原最终失败仍保留、全部原委派 delivered、队列0、新委派0；[结果](resume-main/result.json)、[原回执查询](resume-main/calls.json)、[native 身份](resume-main/native-identity.json)。 |
| [offline](offline/) | 结构化合同12/12、私有 MCP2/2；确定性真实 M14 恢复夹具1/1并保留初红。该层不代替真实模型。 |

18次真实原生 turn/start；已报告累计/增量去重合计619,791 totalTokens，真实中断轮无完整回执、未估算，不是供应商HTTP请求数或计费。主实验和定向补验的源文件是实际作者原样提交的普通本机 Python 代码，可依据各模块冻结测试复核，非产品源。执行依据为 feature/0.1.8 的实际 M14 源；独立 SQLite、native HOME、原生完整 journal 和过程密钥均不入库。native 身份只导出允许字段并记录原日志摘要；文本回执在归档前按当前已知密钥及编码变体扫描。原本地 .log 仅作为证据文本副本保存为 .txt，不把运行日志、缓存或真实用户数据纳入版本管理。

## 核对和复验方式

在项目根目录：

- 不消耗模型、只核归档证据：python3 docs/里程碑/M17_多Agent编排/技研/实验/D20/verify-evidence.py docs/里程碑/M17_多Agent编排/验收/证据/D20_真实M14委派_20261204
- 候选合同、MCP组件：node --test docs/里程碑/M17_多Agent编排/技研/实验/D20/contract.test.mjs docs/里程碑/M17_多Agent编排/技研/实验/D20/mcp-stdio.test.mjs
- live-delegation.probe.test.ts 当前为修正版，须显式提供新建私有 D20_ROOT、WILLYOU_TEST_CACHE_DIR、私有 TMPDIR 及现有模型配置环境，使用该目录 vitest.config.mjs。D20_REPAIR_ONLY=1 才执行定向补验，否则为三模块主实验。必须另有实际模型调用授权；仅对账不触发调用。
- resume-main.probe.test.ts 只接受与首批同一已核对私有根、保留的 SQLite/源码和未收口原生状态，不能对日常项目运行；已执行一次，不重复。
- restart-native-driver.mjs 为真实中断专项，必须新建独立私有 root，在明确授权下才执行；它会终止本轮私有宿主 worker，不终止日常实例。

所有环节的权限、候选数据与正式 App 边界见技术报告。
