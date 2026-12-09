# DEV07 B · M18 A2.0 独立验收分组结果（仅 U/I）

冻结 DEV06-final-source：manifest SHA-256 `a31b88ac18bd64140a627e3bd45623e2cdb7a6291594b850b31bce2761b7ef92`，226/226 overlay + 19/19 approvedAssets 前后逐项一致；私有新增测试仅在本组副本。合同 SHA-256 `505f0e5a95e8c3010c90f2f0c31d52fc68a270e01fde23eaa604783f5b9bb671`。

**本组正式 ID 23 个 / U/I 实际全部或部分已核；整条正式通过 0（E/S及真实前置未被本组替代）。** 本轮补跑断言 118 项：108通过、9失败、1跳过，未累加盟前同版392+172原结果。U层：PASS=13, FAIL=8, PARTIAL=2；I层：PASS=10, PARTIAL=12, FAIL=1。

| 独立补跑 | 实际断言通过/总数 | 失败/跳过 | 原证据 |
|---|---:|---:|---|
| service | 14/15 | 1/0 | `service/result.json`, `vitest.json`, `output.txt`；stdout `964ddc14a3dddcb8…` |
| renderer | 14/20 | 6/0 | `renderer/result.json`, `vitest.json`, `output.txt`；stdout `18b78e19fb76bf45…` |
| renderer-more | 5/7 | 2/0 | `renderer-more/result.json`, `vitest.json`, `output.txt`；stdout `1643feba32f73180…` |
| runtime | 3/3 | 0/0 | `runtime/result.json`, `vitest.json`, `output.txt`；stdout `cd111e502dd8e7e1…` |
| exact-ordinary | 2/2 | 0/0 | `exact-ordinary/result.json`, `vitest.json`, `output.txt`；stdout `ea9e06a1a8fff9c9…` |
| ordinary | 70/71 | 0/1 | `ordinary/result.json`, `vitest.json`, `output.txt`；stdout `7f496e0cae2f2ae2…` |

普通回归跳过1项为源码明确 `M14_REVIEW_WALL_CLOCK` opt-in 的61秒 FIFO 专项，不属于本组 B001 验收要求；未假计通过。

## 逐 ID 结论（E/S缺项单列）

| ID | U / I | 已观测结果 | 未验／缺项 |
|---|---|---|---|
| M18-B001 | PASS / PASS | 新旧导航切换通过；全局只有数字员工和团队模板。；私有普通父任务自然语言输入接收、实际宿主委派回执与子任务创建通过；该输入的模型解释不是本次实证。 | E：真实全局/项目导航与原 O1 自然语言委派/会话列表；原生模型需本人实际可授权输入。 |
| M18-B002 | PASS / PASS | 实际空白创建前计数0，合法合同分析员唯一 ID、V1；重开 SOP 原字节准确。 | E：真实 App 走完整四区、错误/补齐/重开历史；真实设备 Profile 入口用协调者环境。 |
| M18-B003 | FAIL / PARTIAL | 取消复制未写新行；重新复制后真实服务创建独立 ID、保留 source revision，原件不变。；新建 Bot 实测按钮仅新建/模板/取消/添加/创建，无 AI 草稿。 | 产品缺项：AI辅助草稿路径/真实来源、明确取消/保存、实际授权模型，不能转 PASS；E 补全。 |
| M18-B004 | PASS / PARTIAL | 初始头像颜色规范化；PNG/JPEG/WebP各产生有效版本、重开 bytes一致，非图改名后拒绝并保持历史。；真实生产组件文件处理器接收三格式合成File，错 MIME 拒绝并保留最后图，产生精确 bytes；非原生 chooser。 | E/S：生产 Electron nativeImage 解码、原生选择器焦点/上传、真实列表及群视觉一致；sips 注入不代替生产 decoder/原生层。 |
| M18-B005 | FAIL / PASS | 制度文件核对仅创建一次，两个模板复用后移除甲关联，乙及旧历史仍持有 ID。；模板/团队 picker 输入真实工作类型时，匹配模板未显示；代码搜索仅名称职责角色方法。；新增独立实测项目添加成员 picker 按已建工作类型查不到合法目标，原缺项扩大到此实际入口。 | 产品缺项：工作类型筛选（含添加成员）；E 检查真实列表与团队 picker。 |
| M18-B006 | PASS / PARTIAL | 挂载 grilling+how，移除 how 后准确保存；故障包 CHECKS 被变更时 referenceIssues=skill-unavailable，准备无新 Agent task。 | C4/E：实际本机 Profile/model/effort 及真实非官方完整包、不可用方法正反预检；真实加载和授权不得从 synthetic 推定。 |
| M18-B007 | PASS / PARTIAL | 27个实际物化文本包、许可/来源及技术写作稳定正式键，非候选占位；研发gpt-6.2-sol/high、QA gpt-6.1-sol/high。；独立用户复制修改类型/模型不改变原件。；受控实际包 CHECKS 变更后，真实官方模板组件展示“方法已不可用”并提示不自动同名回退，无模型调用。 | C4/E：真实模型 offering 与 effort、方法实际授权/有效驱动/冲突及本机选择；UI 全包版本细查。 |
| M18-B008 | FAIL / PASS | 三个独立成员跨关键词筛选保留；取消当前负责人后 no save、重新选一位保存实际3槽位。；type/model 筛选全局和团队 picker 均未找到应匹配项。；真实 Registry 方法名搜索可以找到匹配模板、选中跨搜索保留；type/model 缺项仍红。 | 产品缺项：工作类型及模型筛选；E：真实跨筛选、保存重开。 |
| M18-B009 | PASS / PASS | P1仅实际经理/研发/QA三人；真实 SQLite 群ID稳定，重开持久。第二有效请求拒绝，不产生第二组。 | E：侧栏头像/群入口与重复真实点击、普通会话列表原保留；真正多进程并发不是本 I 试验。 |
| M18-B010 | FAIL / PARTIAL | 实际P2未确认前无团队；通过同模板手选产生不同Team/group/member ID，P1私人记忆+Work不复制。；原脚本 AI regex 误把官方名“AI 软件研发团队”计 AI；从实测证据严格重核仅上述两来源，无 AI 辅助和复制P1。 | 产品缺项：从已存在项目团队复制草案及AI辅助路径、真实来源/确认；E 与真实模型补。 |
| M18-B011 | FAIL / PARTIAL | 添加及同名重复创建后实际 source revision一致，IDs独立；成员行 visibleLabels完全相同。；真实角色目录返回两个不同成员 ID；另见 R33 合成 admission 独立成员占用，未当作真实额度实证。 | 产品缺项：同名候选明确可辨，真实任务/额度隔离、实际目录查看；E/S如需。 |
| M18-B012 | FAIL / PASS | 按实际 opaqueID保存B并排除自身/他项目选项；两个同名候选隐藏 value 不同、可见 label相同。；官方主架具体错误角色/自审/跨团队均拒绝，默认与手动真实绑定持久。 | 产品缺项：实际复核员用明确身份/职责/实例信息可区分（不是隐藏ID）；E 检查工作规则/生效时间和资格；真实专业证据另验 B067。 |
| M18-B013 | FAIL / PARTIAL | 实际禁用B后 A→B绑定保留，新准备被 configuration-unavailable 阻断；同旧Run快照与回执保持，重启用可准备。；归档服务与FK保护通过，但真实 UI 列表无单成员归档。 | 产品缺项：可达成员归档 UI。真实在途 native 不被无故停止、实时权限撤回/新工作实际阻断、E 及原生行为补验。 |
| M18-B014 | PASS / PASS | 固定时钟两次有效更新，序号和ID不同、时间相同，成员来源v1、latest3、gap2。 | E：实际保存窗口同秒/重开、成员落后差值与用户可见时间。 |
| M18-B015 | PASS / PASS | 两窗口旧 revision被拒；注入实例INSERT失败保留之前V2和对象数，操作 abort/unsettled=[]；之前模板提交后失败测试同版通过。；实际组件点击无变化保存，真实服务版本数仍1；另窗口保存V2后旧编辑器CAS失败，真实错误可见、V2未覆写。 | E：真实取消、双窗口旧保存、受控失败并检视原状态（故障层区分）。 |
| M18-B016 | PARTIAL / PARTIAL | A本地SOP、工作类型、model变化，A2/模板不变；真实 role-directory 改变当前revision和引用，停用后不再候选。；真实 plan/SQLite 显式选择 A2：祖先 plan 选A时拒绝，A2一致才封存；未实现/未核默认A优先级。；真实 ProjectBots 组件局部修改某一具体实例工作类型/SOP/model，提交opaque ID和独立版本；同模板同行/原模板保持。 | 产品缺项/待实现核对：默认角色实例配置/显式选择 UI；C1/E/真实候选授权、实际默认选择的完整场景。 |
| M18-B017 | PASS / PASS | A本地SOP在预览取消后不变，确认覆盖SOP/model生成v3、模板源v2，保留A ID/owner/未选字段及私人记忆。 | E：真实成员页面/差异/取消/确认/私有记忆历史。 |
| M18-B018 | PASS / PASS | 保持旧有效A revision；递增目标v3不被错误改写，权限恢复和无效B 负例各独立。 | E：两窗口真实操作及提示；真实权限授权撤销需要正式本机授权环境。 |
| M18-B019 | FAIL / PARTIAL | 真实 actor binding promotion/old Work 原主体持有旧 member revision；新 Work 新 profile/role bytes、独立 synthetic task/run/turn/session关联。；旧 snapshot、旧回执和主体身份不改；撤回旧 synthetic current proof 禁止 resolve，新的不受影响。；新增精准红测：实际旧 Work SQLite snapshot 仍 frozen-original-target，新Work为 latest-current-target；真实群成员 pane 选旧Work却显示 latest-current-target，误投影当前成员配置。 | 产品缺陷：旧 Work 成员面板按当前团队而非原冻结配置投影，必须区分原冻结身份/版与当前状态。；E/真实模型：实际旧 native task/turn/worker attempt 的运行及继续、旧新配置UI内容、实际撤权；本组合成 native rows 不代替真实尝试。 |
| M18-B066 | PASS / PARTIAL | 所有产品源摘要/IDs/许可/内容逐个核对，空的 projects/profiles/team/work/memory/task/run均零。；已保存的同版 official-methods 原测试明确受损、linked及额外附属拒绝，Registry invalid 显示，不自动模型。；损坏实际已物化包时真实组件显示不可用/缺项，未冒充实际能力。 | E：真正新安装包启动、两次退出/重启、包/SQLite/Registry 实际 UI及故障，原用户数据不动。 |
| M18-B067 | PASS / PARTIAL | 实际主架→本地独立架构；实现评审同具体独立架构双维；QA用例→本地产品覆盖，实际QA具备依赖，六岗按需而非自动添加。；模拟缺独立/产品/QA只创建3成员，规则留 unassigned；完整候选计划真实 seal 与错误/缺门审诊断留证。 | E/真实模型：亲自运行原生负责人/角色/当前成果版本各实际门和普通Bug ON/OFF（B076/B077联验）、真实未执行不能算 PASS。 |
| M18-B068 | PARTIAL / FAIL | 模拟旧推荐 seed→实际完整包引用，稳定ID、用户自建/复制、已有本地实例、原 memory/Work frozen保留，重复登记幂等。；在第二岗 revision INSERT受控失败后保存原指针发现一条官方模板已推进，团队模板指针保持旧版；恢复另一步成功，不能抹去红。 | 产品缺陷：官方种子集合升级失败整体状态混合；修复后保留红绿、两真实隔离构建旧库备份/升级/重启/失败并恢复，真实系统前置。 |
| M18-B070 | PASS / PARTIAL | 核6岗各3段原文与共通文件 SHA，正式写作包真实物化且稳定键；实际角色绑定静态 payload 含本角色不含动态需求、Profile等。；错误/缺包、同名独立用户Skill和错版本原测试通过；通用 ManagedContextController 5 tests真实SQLite receipts、合成第四 adapter。；生产 wiring 未装 native runtime authority；实际模型能力、任务内当前读取、压缩/专业样例/PM首备选择与临时失败不暗换均不能从合成推定。 | C4/C6/E：实际各岗 native system/等效通道和方法真实加载/读当前MD，PM 首备之明确准入、失败/未知/预算/权限；无实证须阻塞，不自动换。 |

## 失败与未实现项（保持原 red）

- B003：AI辅助创建草稿入口缺失；实际官方复制/取消已绿。
- B005/B008：工作类型及模型筛选缺项，匹配模板未显示。
- B010：既无 AI 辅助草稿也无已有 P1→P2 团队复制入口；原 `AI` 误匹配已用原观测标签保留解释。
- B011/B012：两个同名成员真实 ID不同但行与下拉可见标签完全相同，无法可靠选定。
- B013：成员停用恢复已绿，实际成员归档入口缺失，后端归档工作正常。
- B068：官种中途失败后一成员当前指针推进、团队仍旧，数据不整体原子；移除受控故障后登记成功，不抹去原 red。
- B016：实际直接实例编辑/角色候选/显式选择计划守卫通过，但默认成员配置与 Work 显式UI缺项（当前按钮总提交 `selectedRoles:[]`）。
- B019：旧及新 Work 的实际 SQLite frozen model 正确；群成员组件打开旧 Work 却显示新的 `latest-current-target`，与实际旧 `frozen-original-target` 不一致；原native fixture冻结证据仍绿。
- B006/B007/B019/B066/B067/B068/B070：真实模型、完整 App、原生/系统前置未执行，明确阻塞或待协调者，不能由本组数据层替代。

## 原件与复现边界

`coverage-final.json` 按每条 ID 关联实际断言标题/状态、精确测试源码路径与 SHA、vitest JSON及 SHA、具体回执或观察原件SHA；另有 `preflight.json`、`contract-extract.md`、`role-R0.3-extract.md`。

早先 `coverage.json`/`coverage.md` 为补测前版本原件，`coverage-final.*` 为保留新证据的最终本组矩阵。

本组运行命令已全部退出，afterEach 清理本组临时 SQLite/fixtures；私有源、测试和原件保留。未修改公共生产源码或验收账，未操作日常 App、真实账号、模型、外网。
