# DEV17 B004 真实头像 WebP 保存修复及最后冻结包（2026-12-08）

- [275源+19获准资产精确清单](DEV17-source-manifest.json) SHA-256 `88423f30e65956dca9a6091ca29fc8d7b78670207b50a618d7be6af45a543bd2`、[可恢复覆盖源码](DEV17-source-overlay.tar.gz)；依据既有 R1.0/T2.0/B0.12/A2.0，无新需求。 [证据清册](manifest.json)。
- [DEV15 真实红](../M17-M18_DEV15_20261208/DEV15-E-root/B004-final/result.json)：实际原生 chooser 选择64×64合法 WebP，renderer 原字节正确预览，生产 Electron nativeImage 拒保存而保留旧 JPG 版；实际原[主进程诊断](../M17-M18_DEV15_20261208/DEV15-E-root/B004-final/instance-1.log.txt) 与原 App 正常退出。并非截图误判。PNG/JPEG 实测已通过。
- 修复仅头像 WebP 的主进程实际解码。复用现有 macOS 原文件助手 ImageIO 的 byte-only 独立读功能，无项目路径、shell、网络权限或调用方尺寸；RIFF和每个chunk完整、同实际 MIME、2MiB/4096尺寸界限、完整图像源及真实有界解码；精确原字节不重编码。PNG/JPEG 原路径保持，Office 原 raster-inspect/preview 不扩展到 WebP。非 macOS 依赖实际已有 primary 能力（初期批准 macOS arm64），不伪称跨平台实测。
- [root真实新 helper 2/2](DEV17-avatar-native-initial/vitest.json)和 [最终源22/22受影响回归](DEV17-final-check/vitest.json)，node/web typecheck 0/0。原 WebP 546 bytes 的 SHA 和实际原件一致，拒绝错误格式/不完整/缺 helper。 
- [真实最后候选包](DEV17-package-build.txt)、[294项精确构建输入](DEV17-package-overlay.json)、[真正后置核验](DEV17-postbuild.json)与[二进制SHA](packaged-binaries-sha256.json)，macOS arm64 实际 app.asar SHA-256 `74d1744dc3bc652743320da2cbf9ad9a18cc464afdbd2ea22e8228276510ab9b`，原 native file broker SHA-256 `870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3`；构建 exit0、六项真实 packaged smoke 通过。无安装、正式版本号变更、签发 release。
- 当前正式 187 条仍以[唯一联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)为准。B004 原红保留，已补实际 E/S 与字节输入 I；真实 native Agent 资格与专业执行依旧未完成。
- [独立 A 真实源编译及配置持久复验](DEV17-A-avatar-exact/formal-dev17-b004-avatar-results.md) / [原记录](DEV17-A-avatar-exact/formal-dev17-b004-avatar-results.json)：5项原 native/配置/文件实际原断言 + 1项实际 SQLite/BotConfigurationService 补验共6绿。同原WebP真实生成 V2 并准确重开历史，非法非图/尾截断/错MIME 无新有效版本，原 PNG/JPG 与原 Office 路由不退化。测试 helper 二进制只保存真实 SHA、完整编译命令、冻结源及原收据，不入库二进制。

- [B004 原WebP精确真实E/S、无效非图拒绝及同库重启](DEV17-E-root/B004-exact-webp/result.json)：V3 原JPEG保持、完全相同 WebP 原字节经真实原生选择保存为 V4，模板与明确升级后的项目头像一致；非图真实原生选择后保存拒绝，V4与历史不变。两真实进程正常退出且无 renderer 错误。此前颜色／PNG／JPG真实证见 DEV15 原记录。
- [B004 独立严格 byte-only 原合同 I](DEV17-A-avatar-exact/b004-path-contract-supplement-report.json)：1/1，三种额外/缺失/错误路径字段均拒绝，实际自建兄弟文件读取正控制后无观察读写；合法 WebP 持久值与历史、DB和事件字节保持，原样本身份／摘要不变；不外推广义 OS 审计。原失败不删除。
- [B066 DEV17真实末次四阶段复验](DEV17-E-B066-B/coverage.md) / [机器结果](DEV17-E-B066-B/coverage.json)：官方初装六岗和唯一团队、27完整方法，两次真实正常重启，实际损坏私有方法包后不可用并恢复本轮私有字节。四次实际启动正常退出，既有整例不增加本阶段计数。

- [B006 真实 Skill 管理四阶段](DEV17-E-B006-root/B006-local/result.json)：实际全局来源、筛选选定两合法完整方法，V1保存、移除一项V2保存、重启旧V1精确历史、实际选定包损坏明确拒绝/不静默替换，三个真实App均正常退出、无模型与Work；物理测试文件恢复原SHA及mode。C4实际可用Profile/供应商模型与档位、实际方法预检/加载权限并未取得，本条仅部分。

- [A2.0 当前未闭项自主性逐条审核](A2-post-DEV17-autonomy-audit/autonomy-audit.md) / [原机器账](A2-post-DEV17-autonomy-audit/autonomy-audit.json)：原账和 A2.0 合同快照保留；从173未完整项分类本地可自主与实际模型/权限/本人依赖。此为审核候选，不是实际通过数。
- [A087 独立真实 stage-only 进程切点](A2-A087-stage-crash/formal-a087-stage-crash-report.json)：唯一自有子进程在真实物理stage写/fsync、link之前中断，第二实际子进程同库重开核拒绝无注册、unknown保留；确证abort后只清本次对象/幂等，原Work及有效原件SHA不变、无Run/Task。未覆盖其余App真实崩溃与native作者新版，仍部分。

- [A015 原到期历史真实App E及重启](DEV17-E-A015-root/A015-actual-team-entry/result.json) / [受控历史前置原件](DEV17-E-A015-root/fixture-result.json)：实际 production service 原终态 expired、无Run，故意只作历史测试且前置native行全部终结。真实界面由原项目团队进入原Work/计划，核原请求/终结回执和历史检查展开、与当前诊断隔离，同库正常重启仍精确一致；原始入场驱动误折叠红与[修正诊断](DEV17-E-A015-root/driver-diagnosis.json)保留，无新请求或任务启动。至此原U/I/E整例闭合。

- [A063 独立真实物理旧Owner/新Owner互斥](A2-A063-physical-owner/formal-a063-physical-owner-report.json)：真实独立进程、原物理SQLite/native身份helper，第二候选实际被旧shared门拒绝；精确旧自有组排空后新候选获门、原run仅一次recover、原输入不重派且独立无关进程存活。原Work只draft，不冒实际在途Bot和双完整App。

- [B032 真实App原文件树四配对及完整交互](DEV17-E-B032/coverage-final.json) / [原完整运行](DEV17-E-B032/coverage-first.json)：实际普通M14与群相同组件/根/7节点的浅深1440/980对照，焦点、键盘、筛选、长名、树宽/收拢/根、真实菜单及标签拖换和持久重启。真实树拖目录不移动、拖普通composer正确引用但不发送、无受准群目标明确阻止；原三驱动红修正后7/7，四准确App正常退出，物理文件原SHA不变。原U/I/E整例。

- [B033/A079独立真实App及Host结果](DEV17-E-B033-A079/coverage-final.json)：B033新真实Git worktree/schema注册、明确普通合法入口的原确认稿，同主根/工作副本不同SHA、关闭重开及缺失拒绝，原委派child夺权拒绝保留；A079唯一官方团队、原合法三只读禅道能力及旧普通项目入口实际存在，受管Host明确拒越界且外部调用0。两原合同I/E闭合。
- [B015/B018真实双宿主CAS与故障](DEV17-E-B015-B018-root/B015-B018-actual/result.json)：同物理私有库两个独立真实App、旧模板保存拒绝、旧V2升级预览和真实无效B拒绝、受控SQLite提交错误不移动原指针/历史。四进程正常0。B015本地导航与复制取消无新版本，但B0.12现有编辑器明确取消控制缺失由DEV18最小修复并补实包；B018整例。
- [B034真实历史V1/当前V2链接键盘](DEV17-E-B034-root/B034-history-keyboard/result.json)：两个实际原生下拉、实际页Tab+Enter链接，历史拒且真实非编辑输入不改磁盘、当前封存无逐文件历史证也拒，跨项目拒、回原V2。3/3，正向差异/附件仍缺。
- [B052独立四真实物理切点及项目移根](A2-B052-memory-physical/formal-b052-memory-physical-report.json)：实际四子进程切点（stage、materialize、未commit、abort后unlink前），六同物理库独立重开；P1真实移根原ID/hash、P2原件不变，未批与未知保留、确证清理幂等。未测试实际App E，不计整例。

- [B052双真实App与实际受控三故障](DEV17-E-B052-root/B052-actual-retry/result.json) / [真实物理移根、项目DirID编辑及重启](DEV17-E-B052-root/B052-actual-move/result.json)：原V2同屏双窗口旧写拒、V3确定；实际stage mkdir/link/DB commit错误分别无新有效版并恢复私有权限/trigger；同物理库真实项目路径UI更新原DirID、两项目不同原件/历史、pending和unknown不变。原屏外取值及目录/文件inode夹具误判保留。实际九App均正常退出，与独立真实四物理切点S组合按原合同通过；不冒充每个App均在断点被强杀。

- [实际全量原结果（DEV17）](DEV17-full-regression/vitest.json)，874测试文件（666通过、55失败、153全跳）、9074子断言 **7625通过 / 367失败 / 1082跳过**，另1测试异常；[独立逐文件/逐断言诊断](DEV17-broad-A-diagnosis/evidence/broad-classification-final.json)，原文件/原输出哈希保持。直属Bots149/149绿。360红均为基线冻结遗漏的原有M9历史测试素材（恢复真实Git两原素材，代表14/14绿，不追认其余346）；6文件级缺fixture、1Vite外置PDF loader、2依赖缺Python包。5个原5s超时中2独立同判据绿；quit-flow原生产新增3清理对象测试夹具未模拟导致真实超时/异常，独立精确原红→补三顺序和error stub 1绿，生产回调不改；2本机ZenTao合成回环超时待独立同5s获准环境复验。不得称全量通过。

- 全量原 ZenTao 两个超时精确隔离复查（5s 原判据不改）：[DEV17原源](DEV17-zen-exact-root/vitest.json) 附件1绿3747ms、分页运行时1超时5716ms；[原 HEAD e62c1a7f1a精确撤回叠加的对照](DEV17-zen-head-baseline/vitest.json) 同一附件1绿4020ms、同一分页1超时5706ms。[HEAD 恢复清单](DEV17-zen-head-baseline/baseline-inputs.json)。保留实际全量红，不调整原测试超时，也不将该特定5s环境红归因于 M17/M18；没有声称全量通过。

- **后继复验（2026-12-08，DEV23）**：[原失败逐条对照及复验边界](../M17-M18_DEV23_20261208/README.md#dev17-全仓回归原失败的后继定位与原断言复验非一次全绿)。原全仓结果不修改；366/367原失败有精确后继通过，仍有一条原默认超时失败且未重新执行全仓。
