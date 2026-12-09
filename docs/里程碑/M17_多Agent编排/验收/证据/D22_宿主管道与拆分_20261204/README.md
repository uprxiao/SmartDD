# D22 · 宿主管道与负责人拆分验证证据

[原实验计划](../../../技研/实验计划_D22_20261204.md) · [完整报告](../../../技研/前置实验与结果_D22_20261204.md) · [候选源](../../../技研/实验/D22/) · [独立对账](verified-summary.json) · [SHA256](SHA256SUMS.txt) · [凭据扫描](credential-scan.json)

## 分阶段

| 目录 | 内容 |
| --- | --- |
| [stage0](stage0/) | 0 模型预检，Python 3.12.7、Electron SQLite ABI、真实方法发现与只读双区、冻结 D21 业务 oracle 空树负/旧交付树正、12/12 历史故障回放；旧 3.9.6 规格缺陷完整保留。候选计划账本/持久宿主 19/19。 |
| [stage1/initial](stage1/initial/) | 独立两个真实父轮，漏填 PL6 串行理由被宿主拒绝。各 1 轮，原始失败保留、真实排空，未创建 M14 子任务。 |
| [stage1/retry](stage1/retry/) | 唯一一次允许重跑，确定性场景预检后，新真实 Codex/Claude 写入与独立复核、结构回执、当前 Git 集成、3/3；两组4份方法全文与原生会话实际输入的 SHA/精确文本匹配。阶段总8轮。 |
| [stage2](stage2/) | 真实五个独立计划样本，5/5 最终接受、每个同一原生轮首次 PL3 接口声明被拒后自行修正、无 M14 委派；真实 Codex/Opus 模型身份、首/末计划、输入审计。 |
| [stage3/initial](stage3/initial/) | 完整自然主链初次红：真实存储作者通过本地测试，但宿主误将需要尚未实施服务层的7条 AC 提前跑，独立审核实际 BLOCKED；9轮、有界停止，原账不改。 |
| [stage3/retry-preflight](stage3/retry-preflight/) | 唯一离线修正与同原 BLOCKED Git SHA 的零模型真实快照重放，7项延期不是通过；22/22 候选单测，完整最终 oracle 不改。 |
| [stage3/retry](stage3/retry/) | 完整自然重跑四票集成，冻结28/28、独立复验28/28、宿主复跑作者测试28/28；15轮全部完成、15组排空，M14全关系 delivered。自然串行未触发 M12，原 Vitest 明确红保留，阶段3未整体通过。 |

总计37/60真实原生轮（阶段1 8、阶段2 5、阶段3 24）。只针对本轮隔离候选，不是生产验收。

每个实际运行保留可读原始工具回执、真实 M14 状态/进程/原键/会话身份、候选持久账、冻结场景和对应 driver SHA。模型最终文本不作业务判定。宿主方法送达证据不等于模型实际阅读或采用。N1–8 确定性候选校验与生产认证不可混同。各私有原生日志/Home/SQLite 和 API 凭据不入库；仅导出明确字段/哈希。

## 不调用模型的归档复验

从仓库根目录执行：

- python3 -B docs/里程碑/M17_多Agent编排/技研/实验/D22/verify-evidence.py docs/里程碑/M17_多Agent编排/验收/证据/D22_宿主管道与拆分_20261204
- ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron --test docs/里程碑/M17_多Agent编排/技研/实验/D22/host-state.test.mjs docs/里程碑/M17_多Agent编排/技研/实验/D22/plan-ledger.test.mjs docs/里程碑/M17_多Agent编排/技研/实验/D22/review-scope.test.mjs
- 在本证据目录执行 shasum -a 256 -c SHA256SUMS.txt。

原生真实测试未获另行授权不可重发、不可使用日常 App/HOME/数据库；本轮只在独立私有根和已有已配置供应链内测试，严守各阶段轮次与唯一原键。
