# D41 隔离研究运行入口

- 运行 ID：`D41-20261207T020333Z-96c745`
- 权威证据与唯一用例账：[progress.json](../../../验收/证据/D41_通用编排验证_20261207/D41-20261207T020333Z-96c745/progress.json)
- 初始基线：[baseline.json](../../../验收/证据/D41_通用编排验证_20261207/D41-20261207T020333Z-96c745/baseline.json)（实际日期及源码哈希）
- 本目录只承载合成输入、隔离研究程序及可重复验证器，不进入产品构建或生产数据库。真实运行材料在本轮私有域分开。
- 运行边界：0/A 先行、真实专业派发 0；其余组按 D41 计划 §3.2 核具体预算、配置及准入。

## 已执行研究层及下一步

- 当前用例状态、实际分组、证据和限制读取上方 progress.json，不从本说明计算额外通过数。
- A/C 研究程序使用 Python 标准库，不调用真实 Agent。当前同版可以重复如下（给定一个本轮未占用的 scratch/output 路径；不要覆盖原结果）：
  - PYTHONDONTWRITEBYTECODE=1 python3 run_a.py --scratch ABS_NEW_SCRATCH_A --out ABS_NEW_EVIDENCE_A
  - PYTHONDONTWRITEBYTECODE=1 python3 run_c.py --scratch ABS_NEW_SCRATCH_C --out ABS_NEW_EVIDENCE_C
  - PYTHONDONTWRITEBYTECODE=1 python3 test_plan_guard.py
- 原始 A 版本与红证位于各 attempt/source；C 同版 A 回归另账。当前研究程序兼容 A 最终判据及 C 研究层。
- B/C/D/E 真实角色派发均尚未建立，具体预算/配置由用户确认后再核当前可用源、模型与宿主权限。真实调用记录用新的 D41 稳定键，保留完整回执，任何 unknown 不重发。私有状态 .experiments/D41/D41-20261207T020333Z-96c745/native-ledger.json 已初始化（未授权/未派发），不要根据历史 D40 状态猜测。
- 现有 M14 测试及能力定向测试使用仓库外独立 HOME/TMPDIR/cache；嵌套 Git 祖先夹具失败保留。不得把真实 App、供应商、档位或模型行为未证写入通过状态。
