# DEV-01 配置底座生产代码 U/I 与旧功能回归证据

日期：2026-12-07（macOS arm64、本地隔离测试、非打包 App、未使用日常配置或真实外部账号）。基准提交 e62c1a7f1；R1.0 / T2.0 / A2.0；B0.12 原型本单元不改。源文件以 HEAD、DEV-00 原型 overlay 与本目录的 [25 个最终文件哈希](staged-source-files.json)、[源码 patch](DEV01-source.patch.txt) 恢复；最终独立快照包含 4117 个输入文件，[全文件哈希](final-full-source-hashes.json)。初始与最终独立源码、唯一测试夹具修正及原始运行回执在本目录；报告仅去除终端颜色及归一化本机路径，保留原始及归档哈希见 [清单](archive-manifest.json)。本轮源码暂存内容逐项与最终独立 DEV01-verify-source 的 25 条文件字节比对一致。

## 实际执行

| 批次 | 层级、范围 | 实际结果 |
| --- | --- | --- |
| A/B 前置 | SQLite/文件 Bot 模板与团队、新接口 | 先 [9/9](preflight-a.json)，再 [19/19](preflight-b.json)；不重复计数 |
| A 首轮 | 新配置/项目资源/项目和 SSH 本地传输 | [102/103](A/result.json)，本地合成 SSH listen 127.0.0.1 EPERM，环境拒绝 |
| B 首轮 | 迁移和邮件回归 | [无完整报告](B/result.json)，合成 SMTP listener 受沙箱限制而连续 fixture 超时；协调者核对本轮进程 7419/PGID 7419 后仅结束该子进程组，runner 确认 -15、201.22s，不计通过 |
| 类型 | 初始缺未复制的只读旧 M12 allowlist 资产 | [初始红](typecheck-initial.txt)；按 HEAD 原件补齐隔离源，最终 [node/web exit 0](typecheck-final.exit) |
| A 最终 | 同一隔离源真实 DB 和文件、19 个新例 + 项目资源、Project、传输 | [103/103](A-final/result.json)，本次审批的本机 loopback 合成 SSH；未连接外部目标 |
| B-core | 迁移、Agent 工作区、邮件身份、managed-client、已登记宿主、调度工作台 | [62/64](B-core/result.json)，2 条断言的旧表清单及只删单个 0043 迁移历史夹具不正确 |
| B 迁移复验 | 只修旧表清单与迁移后缀回放夹具，增加保留真实 Bot 行断言 | [31/31](B-migrations-recheck/result.json)，[唯一测试路径变更说明](migration-test-only-recheck.json)；其余 33 条沿用未变生产输入 |
| B-mail | 本机 loopback 合成 SMTP 与真实既有宿主冻结账 | [132/132](B-mail/result.json)，517.02 秒；未使用真实邮件凭据、不发送真实外部邮件 |

最终独立用例 **299/299**（103+64+132，不重复计算前置或重跑）。原红测、退出码与实际测试输出保留。pnpm test:prepare 两次在隔离源码完成；无打包 App、无正式 Native 模型 / 系统层 / 角色准入或端到端通过记录。DEV-01 为生产配置底座，不等于项目团队真实业务执行完成，M17/M18 正式 A2.0 验收用例仍按全部必要层级未执行记账。
