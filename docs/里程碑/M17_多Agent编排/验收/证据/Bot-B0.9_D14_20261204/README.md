# D14 前置验证证据

来源及判据：[联合报告](../../../技研/前置实验与结果_D14_20261204.md)，基线为 M17 R0.11 / M18 R0.8 / Bot B0.9。本轮独立隔离资料，不包含日常项目业务数据、模型密钥或正式产品新实现。

- [root](root/)：实际标准 Skills 安装/版本/Registry 投影、现有真实维护门和备份/迁移/重开/项目移动、独立真实进程退出/记忆恢复、Codex 0.173.0 原生实际目录与 linked worktree、外部模型目录与四单独合成技术 probe（不成功/未知不重发）、实际 B0.9 UI 3组；保留原失败截图和日志。
- [host](host/README.md)：真实 M14 集成与候选受理/交付、OS 进程 SQLite 竞争、丢响应、原键恢复、真实资源与 M14 221 唯一用例。
- [workspace](workspace/README.md)：真实 M14 native files、浏览器 scope/SQLite、PTY、Panels store 实际组件桥接，共享/私人访问边界、原文件树当期合同及原回归红。

root 复跑：复制本目录 `root/` 的脚本及 config 到 `/tmp/d14-root/`，创建 `home/ tmp/ cache/ evidence/`，node_modules 关联本仓库既有依赖，工作目录仓库根。`python3 package-manifest.py` 从 D13 固定已归档适配读取生成候选清单；`bash run.sh` 执行隔离包和 migration；`python3 memory-crash.py`、`python3 native-catalog.py` 分别测试候选记忆真实进程和本机 CLI（无模型提示）；`bash regression.sh` 使用单独回归 HOME/TMP/cache；`node abnormal-ui.mjs` 使用本地 B0.9 5179，需 evidence/ui 目录及既有 Playwright。模型脚本仅为已受理尝试的可审计代码，**不应直接重跑未知原调用**；任何新的模型 probe 首先核对实际授权和配置，使用新明确试验编号。两执行者的独立复跑入口见相应 README。源与环境哈希分别见各组；所有文件总摘要见 `SHA256SUMS`。
