# D15 · 真实 Bot 工作能力、长期记忆和稳定性前置验证证据

基线 `feature/0.1.8` / `ae18e0007ae7474ff4484d89aabf754c021f0f9c`，M17 R0.11、M18 R0.8、原型 Bot B0.9。详见 [本轮联合技术报告](../../../技研/前置实验与结果_D15_20261204.md)。仅隔离合成普通业务/研发/文档/技术调研工作。所有模型路线已获准，未调用外部业务工具、未改正式产品、日常数据或发布内容。正式 Bot 验收为 0；真实模型和底座能力候选证据分层，不把不同判据相加当完成率。

- [root/](root/)：26 冻结来源包（470原文件哈希重新核对）及一个本地 technical-writing 待评候选，27 个完整**研究改编方法包**、实际现有安装器与三种 Registry/Projection placements、真实两模型四模式比较、三个真实团队工作链、附加原生完整支持文件和条件方法读回、原生回执独立复核、所有失败及修正。权威 [verified-root-aggregate.json](root/verified-root-aggregate.json)，[候选包清单](root/catalog.json)、[安装实测](root/catalog-install-results.json)、[12 模板映射](root/role-candidate-map.json)、[Codex对照](root/bench-results.json)、[DeepSeek对照](root/supplement/deepseek-bench-results.json)、[三队工作](root/flows/)、[追加实际交付与纠正](root/supplement/summary.json)、[完整包读取覆盖](root/remaining-methods/summary.json)。
- [memory/README.md](memory/README.md)：14真实独立模型会话、长期 Bot 私有记忆及跨项目、团队知识共享与审批、纠正/撤权、宿主重开、模板/真实 Flash→Pro 模型切换、历史经验提炼与上下文预算测量，实际 SQLite/对象完整性及候选 stage 清理风险。权威 [独立汇总](memory/verified-aggregate.json)。
- [stability/README.md](stability/README.md)：21组实际主进程服务/OS进程/原生 Chromium+文件+PTY 既有能力断言（fixture driver 无模型），三 Work，六 Work 突发、三轮复核及真实宿主 SIGKILL 重启恢复、原工作区真实本地网页与文件。保留原错误恢复假设和驱动红证据，明确现有 M14 行为及正式 Bot 资源/恢复需新增接线。

## 复跑和证据范围

`root/` 脚本使用本轮隔离 `/tmp/d15-root`，实际运行在独立私有 HOME、cwd、临时 SQLite 和真实 native CLI。正式业务原始 DB、模型 HOME、进程 stderr 未审查版本、浏览器缓存、密钥不入库。合成工作 ledger 保留复开后实际计数、权威事件、产物哈希和 raw/cleaned native receipts。候选包附来源 NOTICE 和 MIT 原许可文本，版本仅 research，不表示批准分发完整原件。

- 离线复核：按原结构将 `root/` 下脚本和 `candidate-packages/`、清单及实测记录复制到独立 `/tmp/d15-root` 的脚本根/`evidence/`；`python3 -B oracle.py` 核冻结独立期望和变异行为，`python3 -B audit.py` 核已归档真实回执（无新模型），`python3 -B source-dependencies.py` 仅核本地冻结源。`catalog-build.py` 只构造研究包、不执行第三方；`catalog-install.sh` 需要既有仓库依赖和私有目录，执行真实安装器候选测试。
- `bench.py`、`flow.py`、`flow-resume.py`、`supplement.py`、`conditional-packs.py` 为本轮真实模型试验的实际脚本与证据；其中 `claude-native-outside-cwd-red.py`、`flow-initial-red-plan.py` 保存原始驱动/严格失败。**不得直接重放已发或未知请求，不应为了全绿扩大模型预算、削弱文件约束或改写原失败。** 如新一轮明确授权复验，使用新隔离根/新任务 ID，核真实配置及当前 package SHA；`reconcile-unknown.py` 只读取本轮原隔离 Codex rollout、无新请求。
- 另两执行者的私有复验步骤见各自 README。根目录 `SHA256SUMS` 为全组归档总 SHA-256 清单，各子组独立 manifest 保留。用户/其他任务已有暂存内容不改动，D15 不提交、不发布。
