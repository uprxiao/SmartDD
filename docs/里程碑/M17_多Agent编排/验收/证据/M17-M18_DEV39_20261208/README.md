# DEV39 当前官方分发实物复核及独立订阅登录前置（2026-12-08）

不改变已批准 R1.0/T2.0/A2.0、B0.12、角色推荐、真实权限和方法管理设计；未重建、安装日常 App、发模型请求、提交或发布。当前仍复用精确 [DEV38 冻结源码和实包](../M17-M18_DEV38_20261208/README.md)，此前原 Opus 连接 unknown 不重发。

## 一、同当前封闭的隔离真实 App 官方分发实物

[审计源码与结果](installed-distribution-audit.py)、[实际 SQLite/物理包与定稿源对照](installed-distribution-audit.json)。只读打开已经正常退出、精确 data/db inode 与实际结果一致的 DEV38 合成候选私有数据；不创建或复用供应商凭据。核实：

- 1 个稳定官方研发团队模板、6 个对应角色模板；准确稳定 ID、模板版本、原推荐 driver/model/effort（未绑定实际账号）、团队六槽、唯一负责人以及主架构→独立架构、实现独审、产品用例覆盖、QA 实测原规则条件及独立身份。
- 每岗 SOUL/Scope/SOP 真实持久原件、19 个定稿源文件摘要；SOP 包含冻结共通执行规则。每岗主辅／条件方法列表逐项与批准的 D41-E R0.3 配置表比对，不只与代码自身比对。
- 27 个稳定 M13 Registry `bot-method` 身份与实际物理方法包，全部 107 个正式文件（SKILL/CHECKS/NOTICE 与 26 个对应 MIT LICENSE）逐字节 SHA、每包目录及完整 digest、版本和实际路径准确、无多余文件、自动批准为 0。完整包随版本保存在私有 `userData/bot-methods/<key>/<digest>`，不写日常 CLI 的普通 Skill 目录、不以安装自动授权；必须按具体 Work/角色冻结绑定、实际资格与消费另行验证。
- 该 App 私有库原供应商/密钥/原生资格、正式 Work Run/Attempt/独立审核数全部 0；它是实际安装/配置证据，不是本次真实模型 workflow 或新整例 PASS。首轮脚本只在查找定稿 README 时误用冻结生产 overlay（该 README 非生产输入），[原观察器错误](distribution-audit.preflight-red.txt) 保留；改核工作区唯一批准矩阵与实际冻结角色/方法正文，无改产品或实际私有数据，复核通过。

## 二、真正需要本人一次操作的独立 Codex 订阅

复用 DEV30 原已证独立 `/private/tmp/wy30-codex-subscription.gbALgR`，仅空独立 HOME／CODEX_HOME。实际本机 Codex `0.173.0`，已核 CLI 登录命令可用；隔离 file store 原 `login status` 再次返回 [Not logged in（1）](login-status.txt)。不读取日常路径或认证材料，不拷贝 Key、不改供应商或按量路径，不执行模型。

已准备有确切 HOME/CODEX_HOME/工作目录守卫及 `umask 077` 的[官方设备登录助手源](independent-codex-login.command.txt)，仅静态语法及 [--plan 路径检查](login-plan.txt) 通过；不自动发行登录设备请求、无登录成功断言。首次路径检查因本机没有 `/usr/bin/realpath` 已安全停止，[原红](login-plan-red.txt) 留存，以可核 `cd -P`/`pwd -P` 修正，原批准的隔离目录不变。待用户方便时，仅由本人在官方 ChatGPT 认证界面完成，不要求聊天提供密码、验证码或 Key；已授权真实调用范围不重复请求。完成登录后再用同隔离 CLI status 核实际订阅类型，并继续受准原生资格、真实专业与原始回执验证，当前不宣称完整 Codex Work 能力已经实现或通过。

## 三、验收账可追溯性

[原联合执行账链接快照](formal-ledger-link-audit.json) 在本轮追加链接前核 187 个稳定 ID（原 108/79），745 次本地证据引用、105 个唯一实际存在目标、0 缺链接；逐目标摘要有留存。此仅为引用可达性，不用存在文件替代原 I/E/S 判据。完整通过数仍以[唯一原正式执行账](../../执行与缺陷记录.md#a20-正式联合执行账)为准。

[归档清单](manifest.json) 只包含本轮安全摘要和脚本原件，不包含实际数据库、独立 HOME、认证或供应商原始日志。
