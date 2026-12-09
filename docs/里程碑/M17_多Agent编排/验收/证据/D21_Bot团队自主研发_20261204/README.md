# D21 真实自主研发闭环前置技研证据

[Claude Code 原实验计划](../../../技研/实验计划_D21_20261204.md) · [实验报告及逐条判定](../../../技研/前置实验与结果_D21_20261204.md) · [实验源与冻结规格](../../../技研/实验/D21/) · [独立对账](verified-summary.json) · [来源版本](provenance.json) · [SHA256清单](SHA256SUMS.txt)

## 主链（同一真实自主工作与补验）

| 目录 | 实际范围 |
| --- | --- |
| [main-initial-red](main-initial-red/) | 第一次完全新项目/原生会话，真实自主分工和自然拒绝；Skill plugin namespace 与 M14 exact 名不一致，启动红，原进程核实停止。 |
| [preflight](preflight/) | 14项SQLite候选账、实际原生目录发现及 Claude 精确OS只读/写入预检，无模型推理；保留边界。 |
| [main-before-method-resume](main-before-method-resume/) | 修正后第二个完全新项目、真实负责人自然两票、真实作者写／自测／提交；独立发现 AC09、原生返工后当轮方法消费缺失，原红不覆盖。 |
| [main-method-resume](main-method-resume/) | 同工作、同原作者会话实际方法重新验证，形成 version2；真实 reviewer 无实质缺陷但原生只读临时目录阻塞导致 FAIL；原空返工不能作为新版本，保留红。 |
| [main-review-resume](main-review-resume/) | 同候选正确引入真实 reviewer 发起的只读快照测试，核心19/19、独立PASS和完整Git谱系集成；API实际依赖基线、原生写入、自测及commit，方法的 brace expansion 原回执被错误检测，红保留。 |
| [main-final](main-final/) | 对原API回执重新解析，真实同一成果复核，完整 Git集成、28/28业务验收、负责人实际原生交付 completed、全部native组排空；精确Git源码及独立OS快照复验28/28、作者测试22/22。 |
| [main-relation-reconcile](main-relation-reconcile/) | 同原账零原生调用对照实际最终交付凭据，对stock M14遗留关系进行候选明确收口；保留失败的原通知，不重发。 |

## 独立受控及故障专项

| 目录 | 范围 |
| --- | --- |
| [parallel-live](parallel-live/) | 4次原生实际不同成员重叠、同成员串行、普通相同资源等待实际排空，非自然主链。 |
| [resource](resource/) | 实际 M14 DirectoryQueue 隔离组件 + stock ordinary admission 缺口，无模型。 |
| [negative](negative/) · [negative-bridge-live](negative-bridge-live/) | 候选校验器、真实active Run HTTP red actor，N1–6/N8不进入M14生产子任务。 |
| [negative-stale-actual](negative-stale-actual/) · [negative-bridge-initial-red](negative-bridge-initial-red/) | 实际主账备份的旧PASS对交付门禁；真实 Codex reviewer 在只读环境试写被拒的原生 tool call、匹配 denied output；M14 timeline 原误判红保留。 |
| [team-restart](team-restart/) | 真实团队三态同时存在后 SIGKILL、SQLite重开原队列及原键、同原作者新 system 轮、独立复核、原负责人同会话最终 FIFO 收口，详见其验证账。 |
| [controlled](controlled/) | R2 受控故障含真实 Claude 作者/复核者与冻结矛盾合同、独立核验，详报告。 |
| [controlled-r3](controlled-r3/) | R3 确定性真实Git/SQLite初始实验，非模型。 |
| [controlled-r3-live](controlled-r3-live/) | R3 真原生上游/下游补验及其边界，详报告。 |

所有 evidence 私有 SQLite/Home、完整原生日志、凭据均不入库；可阅读实际原生会话身份、工具/提交/复核回执、测试结果、SHA及经筛选的原错误回执。模型报告用量并非账单。验收状态严格保留未满足与受控补验边界。运行中日志用证据文本 .txt 的独立副本保存，原历史结果不改写。

## 复验（无模型）

候选 SQLite 单测使用项目现有 Electron ABI（非普通 Node）：`ELECTRON_RUN_AS_NODE=1 node_modules/.bin/electron --test docs/里程碑/M17_多Agent编排/技研/实验/D21/ledger.test.mjs`，14/14。普通 Node ABI 不符的归档复验红另存 preflight。

在仓库根目录运行：

- python3 -B docs/里程碑/M17_多Agent编排/技研/实验/D21/verify-evidence.py docs/里程碑/M17_多Agent编排/验收/证据/D21_Bot团队自主研发_20261204
- python3 -B docs/里程碑/M17_多Agent编排/技研/实验/D21/audit-lead-inputs.py docs/里程碑/M17_多Agent编排/验收/证据/D21_Bot团队自主研发_20261204/main-final/evidence docs/里程碑/M17_多Agent编排/技研/实验/D21/spec.md
- 已冻结业务独立 oracle：python3 -B -I D21/oracle/run_oracle.py --project <新的隔离复制品>；原实际运行命令、独立 OS profile 见 main-final。未确认授权不得重发原生模型轮。
- 原生测试须依各驱动的严格独立根/明确角色、总量及原键条件运行；中断/继续驱动不得在日常 App 或生产目录使用。
