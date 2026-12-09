# M17/M18 DEV29：官方方法与六岗联合升级，实际旧/新安装包回滚与恢复

- 日期 2026-12-08；feature/0.1.8，Git 基础 e62c1a7f1a3d3fcc32801f173ac6860bd860e055。
- 按 R1.0 / T2.0 / A2.0 的 B066、B068、BOT-25/19 等现行合同修正实际官方种子及方法注册的跨组件原子性。原需求、PRD、共享原型、六岗与 27 份正式方法正文/清单不改。未安装日常应用、提交、推送或发布。
- [当前 318 份冻结输入](DEV29-source-manifest.json) SHA-256 90b85c2f9e8ff4bef26e4b6d98577193653b961cff1f300321e526b1af0d9c53，可恢复 overlay；当前工作区、编译源逐路径一致。[DEV29 正式隔离试验包](DEV29-postbuild.json) app.asar SHA-256 c593930a4f3f66f86413136162207078f989265169fcae56c7f7599a54543c52。实际更早的 DEV06-initial [来源清单](DEV06-initial-source-manifest.json) SHA-256 de35392117ce04bc81f6f5d39eb9788a8e5df101d07bb6dfcb85cae6d7221921，该源码确实只有六岗官方推荐方法（未绑定完整方法目录），不是专为通过而修改的产品源码。[旧包实际构建及六项 native smoke](DEV29-previous-postbuild.json) app.asar SHA-256 b69e76ce2135713005f90d5b0cb0517f096accc0d6ea81bcfa139afc16b2763a。旧源码补齐仅用于打包的 [HEAD 锁定 M9 资源及许可输入](DEV29-previous-package-input.json)，原生缓存依赖固定，无网络模型请求。
- 三个真实包均为 macOS ARM64 隔离试验，显示版本均 0.1.7（不是三个实际发布版本）；第三个用于原失败的是 [DEV28a](../M17-M18_DEV28_20261208/DEV28a-postbuild.json)，原包未修改。

## 原问题与实现

原生产启动先独立提交 OfficialBotMethods.install()，随后安装六岗及团队。后者出现晚段 SQL 失败时，Registry 新条目/新版本已发布，其他官方头停在旧版，用户可见状态与正式分发不一致。两个 [原实现实际 SQLite 红测](DEV29-red-narrow/vitest.json) 使用同样入口（私有冻结 DEV29-red 只是提取与原 main 等价的两次提交），在从推荐转登记以及已有完整旧包引用的两种条件下均重现。更强的 [真实原包 DEV28a 红](DEV29-upgrade-E/red/result.json) 使用真实旧包的原始独立空业务库，故障点是旧团队 revision 2 的 SQL 触发器拒绝；旧全部角色及团队仍 V1，但事后竟有 **27 条**实际官方方法登记（预期 0）。原红及物理库现场保留。

新生产 installOfficialBotDistribution：在 SQLite 事务外物化受控完整 immutable 包并准备角色原内容；同一事务上再次检查原 Registry 行、真实物理位置及全树摘要，更新方法当前登记、各工作类型/角色版本及团队头；迟到拒绝则全部 DB 指针回滚。候选更新缺包不推进原分发；同一版本物理损坏以不可用登记、保留损坏 bytes、不升级角色/团队；恢复完整原 bytes 后须重新登记。预备的内容寻址文件不等于发布或原生可用，不因未发布阶段物理包存在而赋予权限。既有用户目录及冻结旧包原件保留；真实新原生供应未安装仍关闭。

## 实际独立软件和打包验收结果

- [12 个受影响软件文件](DEV29-regression/vitest.json) **211/211、0 失败、0 跳过**；原两条业务红转绿（无改预期），另实际旧版和候选损坏、恢复、正常损坏登记覆盖。Node/Web [类型检查](DEV29-types/) 均 0；旧/新两个真实包 native sqlite/PTY/voice/file/office/watcher 6 项均通过。
- 旧包第一次构建启动失败是私有复制脚本把 scripts/release 当构建产物过滤；[保留原红与十三个原脚本恢复哈希](DEV29-previous-build/clone-diagnosis.json)，随后同源、同缓存完整构建 [通过](DEV29-previous-build-retry/output.txt)。原驱动语法预检失败源保留；后续每段真实 App 执行前 Node 和 CDP 检查均留证，不是产品红。
- 真实旧包的 [空旧库基线](DEV29-upgrade-E/old-red/result.json)、[独立带用户数据的旧库](DEV29-upgrade-E/old-green/result.json) 完成正常启动退出，旧 6 角色/唯一团队 V1、0 条官方 method Registry，后者以真实旧 App controller 准备两个独立项目 12 成员、独立复核关系、用户复制模板及本地自建团队模板、本地 SOP、4 条独立记忆。为依旧合同准备旧 Work 的**前置数据**，使用 [旧实际 host 服务＋明确受控历史 fixture](DEV29-old-history-run/vitest.json)（新增 dormant 无账号 Profile 元数据、自建 Bot 模板及一个已封存 Work），真实旧 DB、原任务/封存计划/不可变配置/收据，唯一受控 native-source 记录在 fixture 内已终结；不是实际发送 Native、账号/权限或业务完成。原全状态 [base](DEV29-upgrade-E/green-base-with-history.json)、[历史](DEV29-upgrade-E/green-history.json) 保持。两个 App 数据根未复制、未用日常数据。
- [新实际包同晚段失败、正常恢复、原界面手动更新及重启](DEV29-upgrade-E/green/result.json)：同一隔离绿根，触发与原真实红相同晚段 SQL 拒绝，新的方法 Registry 实际为 0、角色 V1/团队 V1、用户模板/成员/关系/记忆/旧冻结 Work 不变；启动日志明示旧版本保留。除去自身故障触发器，同一包重启，6 稳定官方模板与唯一团队均 V2，旧 V1 明确可读，27 完整方法每文件及许可/总摘要准确；本地用户自建/复制、项目成员与记忆及原 Work 不静默升级。截图 [旧态保留](DEV29-upgrade-E/green/failed-old-preserved.png)、[新 Bot](DEV29-upgrade-E/green/new-bots.png)、[新团队](DEV29-upgrade-E/green/new-team.png)、[完整方法](DEV29-upgrade-E/green/new-methods.png)。
- 真实界面 [手动更新预览](DEV29-upgrade-E/green/manual-preview.png) 中同时存在 skills 和本地 sop 差异，明确只勾 skills、实际确认，实际 A 实例新增修订及模板来源 V2，保留本地 SOP、指定独立 B、同项目其他成员与另一项目，全部原记忆及旧 Work 快照原样。原该批第三子步骤其后准备新工作时，私有驱动错误给空 AC，产品以“确认稿须包含可判验收条件”正确拒绝；该原失败保留，不覆盖原通过的真实 UI 更新。第四子步骤独立重启核实际更新及原历史通过。[仅补原草案 AC 的同包同根复验](DEV29-upgrade-E/green-prep-retry/result.json) 不重做手动更新、不另建 Work：原 draft 同 ID 从 V1 改为 V2，真实新工作准备候选绑定实际已更新的 A 及其确切配置修订、独立关系；真实预检因无供应者/有效计划仍拒绝，0 新 Native/Run。[实际新配置收据](DEV29-upgrade-E/new-configuration-proof.json)。
- [当前正式候选包全新根 B066 实验](DEV29-final-fresh/result.json)：独立鲜装、正常重启、只破坏一个当前原包附属、再恢复**原字节**后启动。全部四阶段通过，真实 UI/SQLite 27 包、六岗、唯一团队，27→26 可用→27 可用，损坏不覆盖、官方版本 ID 不变、实际受影响角色 Skill 显示不可用；全程 13 类业务/用户配置/密钥表为 0。图片 [损坏可见](DEV29-final-fresh/method-damage.png)。
- [最终只读关机、原迁移备份、三独立数据库对账](DEV29-upgrade-E/post-data-check.json)：共 11 次实际 App 启动，11 原进程全部正常 code=0/signal=null，无 renderer exception，无残留原 PID、三库无 WAL/SHM 残留、外键/quick_check 通过；多次 debugger 先销毁的原诊断保留，原 ChildProcess 正常结束事实独立核。实际受管数据库迁移前 2236e9f5-336c-41cd-9c36-af620bdd6b73 自动备份状态 verified，实际备份 SHA 精确、51 原 migrations、原 6 V1、0 methods、同原旧快照字节完全一致；备份不入库，原红故障触发器仅在独立红库保留，修复绿库无其触发器。

## 原验收边界与未完成

B066 现行候选包对应原合同实际复验。B068 已获得两个真正的早期/当前产品构建与原错误构建的升级、回滚、恢复、手动更新和历史分层事实；**历史旧包是已冻结推荐配置阶段，尚无另行评审的两份不同“完整方法包”发行 manifest**；另完整旧包变更的物理字节/Registry 原路径在 U/I 里以明确旧版本夹具验证。原合同未来两完整分发版本（如真实 1.0.0→新版）真实 App 当前无法冒充已经存在/已评审；仅登记实际新增全包路径和局部配置后继，不把控制性旧历史 fixture 当实际 Native 工作完成。原 B068 仍保守记录部分；有明确完整版本验收前置后可补相应真包，而不为凑测试数擅改当前官方内容。其余实际供应商资格/自然压缩/完整硬权限、真实专业链以及 B035、B036、A047 等缺项均未改变。187 条由唯一联验账按层级维护。

[manifest.json](manifest.json) 保存白名单证据及输入原哈希；日志以 .log.txt 适应仓库忽略规则，字节未改；不含隔离数据库、整个 HOME、凭据、应用包或用户日常数据。
