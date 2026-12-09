# DEV73：M17-A081 原文件/历史成果/实际权限完整验收（2026-12-08）

原 [A2.0 M17-A081](../../测试用例.md) 为 I/E/S 四步、F1/F5。先前“系统 ACL 未验”属现实文件及原授权服务层缺项；不将 A072 的实际受管模型/完整包 ACL 另加到本条，也不缩减本条实际权限。原各 App 与数据库从未重开。

| 原步骤 | 合并实际证据与结论 |
|---|---|
| 1 原任务及群右侧原 FileWorkspacePanel | [DEV17 B032](../M17-M18_DEV17_20261208/DEV17-E-B032/coverage-final.json) 1440/980、浅/深 4 组真实普通 M14/群面板及真实目录树、焦点/筛选、原失败定点复验。 |
| 2 当前、历史原件及真正浏览/筛选/打开 | [DEV17 B033](../M17-M18_DEV17_20261208/DEV17-E-B033-A079/coverage-final.json) 真登记 Git worktree/cwd、同名不同实际字节。[DEV20 真实原需求附件 V2/V1 十一项](../M17-M18_DEV20_20261208/DEV20-E-B034-A081-B/coverage-final.json)；[DEV22 原 Markdown/Git Artifact 两精确版本、原 base/head 及真实文件服务十项](../M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/coverage-final.json)。历史原件只读，原 SHA、版本、scope/lease 绑定；按原权限重选，不 fallback 到同名。 |
| 3 切 Work/项目及撤权，旧来源 | DEV20/22 实际同项目另一 Work、另一 P2、撤回原授权/实际缺失与恢复，旧引用失效，再合法 V2 新授权；源/Artifact/原工作目录精准。新增独立 I/S 实际关闭 A 作用域后旧 ref 拒且无 native 请求，B 读不同物理原件，回 A 仅新 grant 可读。 |
| 4 真实文件服务、path/权限、历史版本和实际 cwd，后台不改变 | DEV17/22 实际原文件/Git/SQLite、原 native 菜单、只读输入/保存不改原件、实际来源物理缺失回绝；新增真实 OS 权限否定及恢复：非 root UID501，自建 A 文件 0600→0000，OS EACCES，实际生产 FileService 通过真实打包 native broker 返回 PERMISSION、不返回原字节；恢复 0600 后同 inode/哈希，只在合法作用域恢复读。两项目/Task 实际 SQLite 原行、两实际文件字节、在途计数原样；无模型或外部服务。 |

[实际 I/S 收据](physical-native-receipt.json) 五项均 true，实际 Electron run-as-Node [1/1](vitest.json)，[隔离测试源码](a081-physical-native-permission.test.ts)，[独立物理末态](post-physical-verification.json)。16 个真正 native 文件请求均结束、0 watcher/holder、数据库 56 migrations/quick_check ok、无 WAL/SHM。原独立 ps 工具受环境限制，协调者只读 [精确 PID 与 holder 复核](worker-ps.txt) 均空，未绕过工具。新 I/S 不冒称本次是真 App/模型调用；已实际打包 App E 原证逐项引用。 

[全部旧原证 SHA、29 完整文件、6 个关键函数/接线及变化边界](a081-contract-source-evidence-review.json)，[直到 DEV72 的原合同连续性](DEV72-source-continuity.json)。当时 DEV67a 包 asar b6e9bff3…8da，真实 native 文件引擎 870f4b99…a3。开发源 DEV67b→DEV72 仅另组预算诊断与测试；本例受影响源逐 SHA 一致。原物理权限、项目/工作、原历史、真实 UI 和数据库全部按**原四步骤的 I/E/S**验明，本例正式通过；不外推 A072、其它受管模型 ACL、原生长并发或外部服务。终版依统一规则复验受影响项。
