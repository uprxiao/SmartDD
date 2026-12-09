# DEV18 原定稿模板／成员显式取消修正与新候选包（2026-12-08）

- [源码清单](DEV18-source-manifest.json) SHA-256 `0104587ab91d5a533c4eafab8094e1f2eca94f96597dbc290d2ee7b16f2a9b76`，275覆盖+19批准资产；[可恢复覆盖](DEV18-source-overlay.tar.gz)，与DEV17只有4路径差，3个renderer生产文件、1个测试；无需求或原型改动。
- [DEV17真实双窗口业务原证](../M17-M18_DEV17_20261208/DEV17-E-B015-B018-root/B015-B018-actual/result.json)：no-op、复制取消／导航丢弃、CAS、DB故障与重开实际绿，但是现有编辑器显式取消控制缺失。批准 B0.12 原型 footer 有取消。[原2个真实组件红](DEV18-cancel-red/vitest.json)；小范围恢复真实明确取消，不产生保存请求，仅重新建立当前模板/实例 draft 的原配置。官方、历史、归档只读不渲染取消；新建/复制继续原已有退出控制。
- [最终受影响36/36软件绿](DEV18-cancel-green/vitest.json)，[node](DEV18-types/node.exit)/[web](DEV18-types/web.exit)均0。
- [实际294项构建和源核](DEV18-package-overlay.json)；原两次环境红保留：[私有HOME Rust缺默认](DEV18-package-rust-env-diagnosis.json)（已安装固定1.92直接二进制），[错误pnpm导致依赖收集失败](DEV18-pnpm-env-diagnosis.json)（本机锁定10.27.0同环境实际list0）。原完整编译成功、源和输出摘要未变化，只继续同构建脚本打包/native smoke后缀而非重复编译。
- [实际打包](DEV18-package-resume.txt) exit0、[六native smoke](DEV18-packaged-smoke.txt) exit0；[终包核对](DEV18-postbuild.json)。macOS arm64 App.asar SHA-256 `276373841bdc6fdc803a876f6e2dd440c8f84e9497a451cd8cc1f4e76bf31acb`，native file broker SHA-256 `870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3`。仅隔离候选，未安装或发布。实际显式取消真实 App 定向复验完成。
- 唯一正式结果见[联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)，保留原使用者证据边界，真实native资格尚未完成。

- [独立A精确DEV18回归](DEV18-A-exact/evidence/formal-dev18-a-report.json)：仅新测试叠原旧生产实际2/2红；同新冻结全36/36及node/web 0/0，逐全树比对除预定测试外仅3 renderer生产路径变化。实际组件受控RPC，不冒E。

- [独立 B015 实际 App 完整定向](DEV18-E-B015-cancel-B/coverage-final.json) SHA-256 `258ccd63d99809694827ca2ac35f170704789bf97ad8a90f0baaff3b293dc10b`：原真实模板名称/职责/SOUL/Scope、成员 SOP 与实际原生复核选择 B→C 后明确取消恢复，3项通过含同物理重启；原3个只读项驱动将 disabled 控件无 hit-test 误作缺值，保留 [原红](DEV18-E-B015-cancel-B/B015-cancel-real-run-1/result.json) 及 [只读修正原3/3绿](DEV18-E-B015-cancel-B/B015-readonly-targeted-run/result.json)。实际官方、历史模板/历史成员无取消/保存、原字段和字节不变；5次真实 native 菜单回执，3个实际 App 正常退出，7个配置表/物理内容及15安全计数恢复原样。连接原 DEV17 CAS/DB 事务原证，B015 原合同全层通过；不影响真实未接通的 Native 运行。

- [B063/A083 双真实版本升级、故障和恢复](DEV18-E-old-upgrade-root/coverage.json)；[完整12项实际最终原证](DEV18-E-old-upgrade-root/upgrade-resume-partial/result.json) SHA-256 `ec14c093f418212b64da1978d83a3d834dfa03c7cad00542869fabc1e804880e`：真实旧 c2dcfab9f （asar `76e75690…`，42迁移）与 DEV18（54迁移）同物理 gate 先锁、再增量升级，原项目／普通未发送草稿／暂停计划／纳管 Skill/配置及手动与原 migration backup 均保留；实际新页面创建六成员/团队记忆并重开。旧真实版本拒绝更新库、无写入。独立第二旧库原新水位 INSERT 故障真实回滚，旧42/旧数据原样，移除测试专有触发器后原 journal/backup 实际恢复。5个真实 UI 宿主正常退出0，3受控实际启动正确拒绝1，原外部驱动四类红保留。B063 本条 I/E/S 完整（私有真实旧库，不读取个人库）；A083 与 B064 的真实既有受理/unknown、工作树、普通/定时原生实际运行仍部分。
