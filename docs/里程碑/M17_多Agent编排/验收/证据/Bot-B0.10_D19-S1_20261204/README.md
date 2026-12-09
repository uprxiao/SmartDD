# Bot B0.10 · D19-S1 真实研发闭环补验

2026-12-04；M17 R0.14 / M18 R0.11。用户明确允许在 D19 原 38 次真实请求之外另开最多 12 次同实验、同预算补验。**实际补验已完成：负责人锁版、真实独立测试工程师逐项验收 29/29 PASS、最后负责人回执 ACCEPTABLE_FIXTURE。** 这是隔离的物料库存研发样例，不是 WillYou M17/M18 生产实现或正式 App 验收。

- [D19-S1 补验与结论](../../../技研/前置实验与结果_D19补验_20261204.md)
- [D19 首批历史证据（原样保留）](../Bot-B0.10_D19_20261204/README.md)
- [实际授权及上限](evidence/s1-authorization.json)、[完整累计核对](evidence/verified-summary-s1.json)、[当前任务/复审/租约账](evidence/host-state.json)、[最终处置](evidence/s1-final-disposition.json)。

## 真实关键回执

| 步骤 | 独立实际证据 |
| --- | --- |
| 库存模块第四轮复审 | [41 规格 PASS](evidence/artifacts/41-spec-a-v4.json)；A-v4，三次返工后通过 |
| B 原子自测修复 | [42 原作者精确修补](evidence/artifacts/42-codex-rework-b-tests.json)、[B-v3 实际标准库自测](evidence/actual-verification/s1-a4b3-self/result.json)、[原 Python 浏览器测试](evidence/actual-verification/s1-a4b3-author-browser/result.json)。仅两个测试文件改动，运行时不改；[前置诊断副本边界](evidence/s1-browser-probe-isolation.json) |
| 大范围审查失败与重规划 | [43 未知/中断回执](evidence/turns/43-spec-b-v3/result.json)、[原私有执行回执核对](evidence/s1-spec-unknown-reconciliation.json)、[44 明确预算失败](evidence/turns/44-engineering-review/result.json)、[45 真实负责人新任务计划](evidence/artifacts/45-lead-review-replan.json)。旧任务未重发、单次预算未提高 |
| 当前版本 B 指定规格复审 | [46 服务/API](evidence/artifacts/46-spec-b-service.json)、[47 UI/测试](evidence/artifacts/47-spec-b-ui-test.json)、[两实际范围合并 PASS](evidence/artifacts/s1-spec-b-combined.json) |
| 当前版本独立工程规范评审 | [48 事务](evidence/artifacts/48-engineering-a-txn.json)、[49 幂等/HTTP](evidence/artifacts/49-engineering-b-idempotency.json)、[两实际范围合并 PASS](evidence/artifacts/s1-engineering-combined.json)；为具体关键工程范围，不冒称全文件逐行审核 |
| 负责人锁版并批准团队记忆 | [50 LOCK/实际批准回执](evidence/artifacts/50-lead-lock-memory.json)、[锁定文件清单与摘要](evidence/artifacts/int-v1-s1-manifest.json)、[实际批准 R11/R22](evidence/artifacts/s1-team-memory-approved.json)、[权限/版本选择测试6/6](evidence/s1-memory-selector-tests.json) |
| 独立测试/最终交付 | [51 真实测试报告，29/29 PASS](evidence/artifacts/51-tester-final.json)、[实际记忆注入](evidence/s1-memory-injection.json)、[真实测试 Bot 已使用证据](evidence/s1-memory-consumption-verified.json)、[52 负责人真实交付](evidence/artifacts/52-lead-delivery.json)、[完整历史统计核对及勘误](evidence/s1-delivery-ledger-reconciliation.json) |

## 锁版后的真正执行

锁定版本 `int-v1-s1`，源摘要 `03968b5a48cdbf24567a615b1c38bda4c568cd0d7e8e7872832d66cad2cf6682`。21 个文件；锁前候选与锁后源逐字节一致。以下是锁后新一轮隔离本机实际测试，不复用旧版通过数充当当前结果。

| 实际测试 | 回执 |
| --- | --- |
| 独立 API/SQLite/重启 | [31/31](evidence/actual-verification/s1-lock-api/result.json)，映射全部 AC01–AC29 及并发/时钟附加 |
| 独立真实浏览器主流程、补充界面、实际跨月 | [16/16](evidence/actual-verification/s1-lock-ui/result.json)、[12/12](evidence/actual-verification/s1-lock-ui-extended/result.json)、[1/1](evidence/actual-verification/s1-lock-date-ui/result.json) |
| 实际测试 Bot 原自测 | [17/17](evidence/actual-verification/s1-lock-team/result.json)，其原生成测试脚本原样 |
| 实际研发原自测 | [标准库25/25](evidence/actual-verification/s1-lock-self/result.json)、[Python 浏览器1/1](evidence/actual-verification/s1-lock-author-browser/result.json)；后者单独实际执行，非跳过通过 |
| 缺陷/极端数字/ID | [4/4](evidence/actual-verification/s1-lock-defects/result.json)、[2/2](evidence/actual-verification/s1-lock-number/result.json)、[6/6](evidence/actual-verification/s1-lock-id/result.json) |
| 真实界面错误、真实断服务、禁止修改流水 | [日期错误提示](evidence/actual-verification/s1-lock-stats-edge/result.json)、[断开服务测试](evidence/actual-verification/s1-lock-disconnect/result.json)、[只读路径四个方法结果与数据不变](evidence/actual-verification/s1-lock-readonly/result.json) 均通过 |
| 汇总 | [13 层级和逐 AC 真实证据](evidence/artifacts/s1-locked-actual-evidence.json)，报告不冒充正式产品验收 |

实际截图（合成项目、1440×900）：[物料](evidence/actual-verification/s1-lock-ui/materials.png)、[低库存](evidence/actual-verification/s1-lock-ui/stock-low.png)、[流水](evidence/actual-verification/s1-lock-ui/movements.png)、[编辑后物料](evidence/actual-verification/s1-lock-ui-extended/edited-material.png)、[概览](evidence/actual-verification/s1-lock-ui-extended/overview.png)、[11 月全部统计](evidence/actual-verification/s1-lock-date-ui/nov-all.png)、[11 月五金统计](evidence/actual-verification/s1-lock-date-ui/nov-hardware.png)。

## 可运行样例及复查

[锁定的完整样例源码](source-versions/int-v1-s1/)。本机 Python 标准库与 SQLite 即可运行。切换到此目录后：

```sh
DB_DIR=$(mktemp -d)
python3 app.py --db "$DB_DIR/stock.sqlite3" --port 18765
```

在本机访问 `http://127.0.0.1:18765/`；使用新的独立 DB 与空闲端口，不对外部署。本轮所有测试服务及原生进程已关闭。

本档为首批增量；[首批证据](../Bot-B0.10_D19_20261204/README.md) 保留早期原红/原始回执与旧源，未被本档的通过写法覆盖。[继承文件清单](inherited-first-batch-index.json)、[精确归档校验](archive-verification.json) 说明每项继承及大体积脱敏原生事件的无损 gzip；`SHA256SUMS.txt` 核验本档字节（不含自身）。封存了真实 native 被授权方法读取、实际回执和 [实验驱动](harness/)，但不附凭据、运行时 HOME 或原始实验 DB。后续复验不应盲目重发旧请求。
