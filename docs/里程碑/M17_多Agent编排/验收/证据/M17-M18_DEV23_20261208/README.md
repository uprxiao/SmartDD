# DEV23 精确原启动历史及接受后原键查收（2026-12-08）

- [冻结源清单](DEV23-source-manifest.json) SHA-256 8a56ea8ae148cefa8f762c6caa38dd950552c0002087bd30dd62eb15c2dd6567，295+19；较DEV22只涉及真实 Work 计划页及其渲染测试两个路径，全部后端、存储、Native资格边界不变。
- 原计划页只在有候选且未受理时渲染最新预检卡片，受理后甚至原pending查收按钮消失，无法查历史。现复用计划页原卡片：accepted/sealed、其它确有历史且暂无计划的状态可查，当前与历史精确原请求/终结回执，选择旧项不允许启动、撤回、新预检；原未知按原键查询结果并显示精确原件，即使不是最新；当前原准备仍可真正撤回，原终结未观测不能生成新键。无新导航或产品权限，不改启动事务。
- [原冻结DEV22生产同四条新断言实际4红](DEV23-history-red/vitest.json)；[当前全部19个原/新renderer断言通过](DEV23-history-green/vitest.json)；[首次相关3文件119/119](DEV23-targeted/vitest.json)，node/web均0。已完成实际构建，A的实际预检历史、撤回、查收、重开等继续按其原层级取证；无合格Native供应时正向受理/实际原生运行不能声称完成。
- [314项准确构建来源](DEV23-package-overlay.json)。

- [精确构建与后验](DEV23-postbuild.json)：源314项前后一致、exit0、六实际 native smoke；asar SHA-256 d587aa3bf03ab6878c0a52af8ea5c5e27dca108fd089b11fc6cf283e2fdc8d3b，exe 5ffa78cff7f6c8e6e55ab62699da81fbe5ed8093ba61c5160284e112b25ccb10，最终另复核 node/web0/0。

## DEV17 全仓回归原失败的后继定位与原断言复验（非一次全绿）

- 原 DEV17 全仓实际 874 文件、9,074 断言：7,625 通过、367 失败、1,082 跳过，另 1 unhandled；原始失败记录保留。DEV23 [原失败逐条精确对照](DEV23-broad-regression-successor.json)：不改预期、不改生产冻结源314项。私有测试树先从原 HEAD 补齐8件既有跟踪夹具，选跑原48个 M9 相关文件，47文件、441通过/2失败/5跳过；另两失败由新增暴露的两件同一 HEAD Excel 夹具缺失导致，[仅补原夹具后原计算文件5/5](DEV23-m9-calculation-cascade/vitest.json)。逐个原断言名检查，原360失败全绿、6个原hook/import失败文件也有实际通过，按原48文件终态合计443通过、5原跳过（不是同一次全仓跑）。[第一次48文件原始记录](DEV23-m9-restored-regression/vitest.json)。
- 原PDF原型1条因私有树共享Vite路径，改用同一 HEAD 原文件、没有修改该断言，[真实复验1/1](DEV23-pdf-prototype-recheck/vitest.json)；[原合成Python loopback两条复验2/2](DEV23-python-loopback-recheck/vitest.json)使用机器已有与 CI 固定版本相同的 Python 3.11/PyMySQL 1.1.2/psycopg2-binary 2.9.10，未安装依赖、未使用外部服务。与此前的原 builtin-package、extension、ZenTao-data、退出夹具等精确后继证据合计，原367失败中366有逐条后继通过，未重跑整个全仓且不回填原结果。唯一原 ZenTao-runtime 同样默认5秒超时仍红，[单独实际6,024ms](DEV23-zen-solo-final/vitest.json)，原HEAD也约5,706ms失败；暂不侵入其他阶段或通过放宽超时掩盖。

## B027/B028/B029/A080 独立真实 App 首测（保留产品与驱动红）

- [独立覆盖说明](DEV22-E-B027-B029-A080-B/coverage-dev23.json) / [14 个实际子判据原始账](DEV22-E-B027-B029-A080-B/B027-B029-DEV23-real-1/result.json)：11 绿、3 红；不会以子判据替代四条正式用例。真实打包 App 源314项及包核；私有实际 SQLite/生产服务、明确受控原 Task/Run/Turn/复核前置，不启动模型、不假资格。四业务页签、四阶段六计划节点含拒绝诊断、五真实已派节点/七尝试、原冻结成员、成果引用与具体质量门、工作信息切换等实际通过。两条明确产品红：计划仅显示检查数量，未展示原条件、绑定和维度；[点击原 M14 会话「只读」实可编辑](DEV22-E-B027-B029-A080-B/B027-B029-DEV23-real-1/B028-original-M14-readonly-or-red.png)。原断言保留，后继修正另记。
- 旧尝试真实原生菜单选择、同一 Task 的原 Turn 精确读取、100→526条全部原项、跨500批搜索唯一旧 marker、清搜索、旧V1及独立技术FAIL/业务PASS、另一 Work 及原普通 Task 进入同一记录通过；返回最新的第二次原生菜单操作遭 AX/driver 截断与 gate 超期，属于原驱动红而非产品已通过。PID30402 本轮隔离 App 正常退出0、renderer异常0，所有保护表和精确身份同原，进程/监听均释放。归档仅68个核实证据，不含实际数据库、日常数据、凭据或包。

## A014/A016/A017/B023 原历史独立实包复验与跨层归账

- [真实原界面及前后精确数据](DEV23-E-history-A-ready/formal-dev23-history-a-report.json)保留原判定和全部原红及复验：DEV22 实包两个产品红、最初夹具 uptime 环境拒绝和 Node18 驱动红、DEV23 初次5真绿/4 macOS native select 驱动红；同原物理库重开，8次原生菜单精确旧/当前操作，四个原驱动红全部真实复验通过，共9个实际局部判据，不重复业务操作、不冒充9个整例。4 个正确绑定 App 正常退出0，renderer异常0；原 SQLite/固定 Work/Task/Run/历史记录、P2作用域拒绝、仅恰一次新预检/始终只有原B已受理唯一Run且当前无真实Native资格；无日常数据。
- [独立逐条原合同核定及后续P0](DEV23-E-history-A-ready/formal-adjudication-and-p0.json)：A014 原 U/I 双连接先后、实际竞争及终结同一，DEV23 后端不变且原测试回归绿，加本轮真实有权UI撤回/重开原唯一收据，U/I/E 原宿主收据合同闭合；受控前置实际生产服务事务，不证明原生产Native正向或实际模型。A016/A017/B023 已补历史、新键/原键和跨项目等局部E，剩实际获准配置修复成功、真实客户端未知原键、实时撤权S等，仍部分。归档105个核实 whitelist，保留原结论及跨层新增依据，不复制原数据库/HOME/凭据。
