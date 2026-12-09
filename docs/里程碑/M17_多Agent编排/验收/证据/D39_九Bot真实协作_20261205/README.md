# D39 · 阶段验证证据

[实验报告](../../../技研/前置实验与结果_D39_20261205.md) 与 [现行 R2 计划](../../../技研/实验计划_D39_20261205.md) 为本轮入口。

- [frozen-inputs.json](frozen-inputs.json) 保存原稿、R1、D38 角色 manifest、业务规格、原始验收、断言后缀、适配与参考程序 SHA-256。
- [oracle-reference-first.txt](oracle-reference-first.txt) 为参考程序在独立候选进程下真实 28/28 的原始结果；[oracle-negative-fifo.txt](oracle-negative-fifo.txt) 为两个冻结 FIFO 业务负控，二者按预期失败。
- [local-isolation-probe.json](local-isolation-probe.json) 保存实际本机候选进程的六条合成访问判据。作用范围仅为本次本机业务程序。
- [role-preflight.json](role-preflight.json) 保存原宿主目录查询与当时原生委派准入受阻事实。
- [role-text-p0.json](role-text-p0.json) 保存后续直接文字推理的 10 次真实请求：9 个角色有终态、匹配模型开具的校验码与短产物，Neon 一项结果未知。无原生 Agent 调用。
- [verification.json](verification.json) 保存核对状态及适合归档的原始证据 SHA-256。

- [p1-text-receipts.json](p1-text-receipts.json) 为 P1 实际文字模型 16 次请求回执与初稿/复审记录；[p1-feasibility-result.json](p1-feasibility-result.json)、[角色脚本](p1-feasibility-author-script.txt)、[真实执行输出](p1-feasibility-output.txt) 为架构师固定 SQLite 技研证据。
- [p1-source-boundary.json](p1-source-boundary.json) 保存 P1 当前收口的生产源码摘要、空合成候选库和范围核对证据。

- [backup-config.json](backup-config.json)、[backup-p0-product.json](backup-p0-product.json)、[backup-verification.json](backup-verification.json)：用户另行批准的独立备选配置实验，原首选记录不变。

- [backup-p1-receipt-index.json](backup-p1-receipt-index.json)：备选 P1 31 次实际请求元数据及原始本地回执摘要。
- [backup-reference-transport.txt](backup-reference-transport.txt)、[backup-p1-architecture-probe.txt](backup-p1-architecture-probe.txt)：参考程序及固定架构实验真实输出。
- [backup-p1-candidate.json](backup-p1-candidate.json)：真实 A 候选提交及生产源码未变核对。
- [backup-p1-r1-author-check.txt](backup-p1-r1-author-check.txt)、[backup-p1-r1-close-proof.txt](backup-p1-r1-close-proof.txt)：两个实际未通过的作者测试输出；保留失败及底层业务响应。
