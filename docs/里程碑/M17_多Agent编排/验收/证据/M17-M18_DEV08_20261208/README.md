# DEV-08 · 正式红点修复、新包与继续验收（2026-12-08）

依据[共同正式基线](../../../开发基线与实施记录.md)，分支 feature/0.1.8、HEAD e62c1a7f1，macOS arm64／Electron 42.11.14。生产候选尚未提交、安装或发布。本记录与 DEV07 原红及研究 D42 不混算。

| 冻结与实际证据 | 结果和边界 |
| --- | --- |
| [DEV08 初始 244＋19 清单](DEV08-source-manifest.json) / [node/web 初始红](DEV08-node.txt) / [A 原运行](DEV08-results/A/result.json) | SHA ee7f7564beb386efd5ed7c02d635cdf87c50bbed31729d74313fc31efdb7206f；447 中 445 通过、2 个运行中范围变更测试因漏 import 失败。 |
| [唯一修正源清单](DEV08-repair-source-manifest.json) / [A 同判据](DEV08-repair-results/A/result.json) | SHA a13df332308e0c534d810820dbe6bb1ec2a56ab3a85543c34fa47eca0610fe03；14 文件 447/447、node/web 0。 |
| [B 原环境红](DEV08-results/B/result.json)、[原因](DEV08-A-formal/B-timeout-diagnosis.json)、[未开始的 B 21 文件](DEV08-A-formal/B-unstarted/result.json) | 默认沙箱实际监听 127.0.0.1 EPERM，58 个 SMTP 前置超时、600s 原 runner 退出，未执行其余文件。独立其余 437 子测试：431 通过、1 旧全表期望漏 0051 新表（实际迁移有表）、5 既有 opt-in 未执行；独立仅补新表期望后一项原判据复验通过，不删表或缩减断言。 |
| [SMTP 原回环独立复验](DEV08-smtp-local/vitest.json) | 明确工具审批，仅 localhost 网络策略，真实合成 SMTP 132/132、实际运行 616s；无真实邮件或外部账号。原 EPERM 保留。 |
| [包覆盖清单](DEV08-package-overlay.json) / [构建与真实组件烟测](DEV08-package-build.txt) | DEV08 修正源本机私有包 SHA-256 `b8bfde3c0506091061bebb28c65f3515df86ceb590c81db1842a4a7d46a56435`；6 项原生组件烟测通过。 |
| [实际 App 首启动环境红](DEV08-app-1/startup-error.txt)、[同包正常 App 路径](DEV08-app-2/result.json)、[真实 UI 证据](DEV08-app-2/) | 外层 localhost sandbox 与 Electron 原生 GPU/网络子进程 sandbox 嵌套失败。明确工具批准下以独立 HOME/userData、死外部代理和原 App 自身正常 sandbox 重跑同包；不关闭 App 自身安全设置，不声称还具有外层网络沙箱。6/6 正常退出、renderer errors 0，九个实际观察步骤绿，不能当作九条完整正式用例。实际全新及两次重启 ID/角色/完整 27 包、损坏文件不静默加载；真实一条普通消息（未实际 native 答复）→两独立短目标 Work→聚焦/全部、补充、澄清、确认、受阻无 Task/Run、原记录重启保持。 |

## 逐条正式结果

- [A 组正式 29 ID](DEV08-A-formal/formal-dev08-a-results.md)：通过原纯 U/I A020 一条（第四驱动结构用例等原证不重复计），24 部分，3 阻塞，A024 沿用原基线。原 5 夹具红均保留，针对性同判据修正复验，各实际范围单列。A011 配置/方法、A006 新需求原版及旧成果保留、原真实 M14 关联/安全重做账、条件审、完整原件/unknown 等真实 SQLite 与合成 native proof 通过，不作专业模型、系统 ACL 或正式 E。
- [B020–B030 11 条](DEV08-B-formal/evidence/B020-B030-retest.md)：短目标与普通群消息存储、原启动诊断、准确尝试/聚焦局部修正；仍发现 B027 当前独立技术/业务维度投影、B028 原命令/文件/工具元数据及详情顺序、B029 历史搜索/旧版成果三个业务红；真实负责人普通问答和专业准备仍缺。
- [B047–B053 7 条](DEV08-B-formal/evidence/B047-B053-coverage.md)：实际 SQLite/文件及独立临时 Git 工作副本证据；记忆来源 UI B047、审批来源 UI B049 两红；自动经验/真实 native 权限、已明确 aborted 的精确安全清理仍待对应生产实现和实际复验。
- 后续 DEV09 第一批已针对原红修正：真实独立维度、精确原时间线字段/分页/搜索、尝试成果及历史复核、记忆来源/批准原链、明确 aborted 对象安全清理、受理后原冻结负责人补充接收及受管 M14 同 child 返工。 [DEV09 第一批 196 子测试](DEV09-target/vitest.json) 为 194 通过、1 红、1 既有跳过。新增实际 M14 回合首次在第二次 open 权限检查遗漏 admittedTurnId，初红仍保留；[仅增加诊断的原错输入](DEV09-rework-diagnostic/output.txt) 明确原实际接收但启动前 STATE 拒绝，[生产续传原 turnId 同判据 1/1](DEV09-rework-fixed/vitest.json)，同原 M14 Task/委派/新原尝试及原 native binding/id（脚本替身 Driver）实际局部回归通过；不代表真实供应商。DEV09 其他正式独立复验和终版待归档。

[原件 SHA 清单](manifest.json)（193 件，SHA 1bf4ce22c0ed3695fbcaf0b4dce5ce52dcf0063058ace9e08169be600ff6376c）。仅保存本轮脱敏／合成开发输出、测试、截图、源清单，不保存私有运行数据库、账号或安装包；原系统/研究/实际模型前置不写已通过。

- 证据打包修订：10 份原日志仅在入库副本改为 .txt 扩展名以遵循仓库忽略规则，字节/原 SHA 不变，原路径清单 [manifest-original-paths.json](manifest-original-paths.json) SHA f1c8b0f0b607942c4909d4b797d2078f1c402069a99a71493e0cd662c7698a76。
