# DEV07 B 第二批原红复验（冻结 237+19）

- 完整 JSON：`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/retests-coverage.json`，SHA256 `b3a3ff9be8d1eff1531299de8b89bc6016e996c22779ecb3c54ee377f008e665`。
- 冻结及私有副本均逐路径核对；前轮9个直接业务红证及 B016缺项历史报告原哈希保持。
- A 批原 405 tests（404 pass/1 fixture race），严格唯一实际 option 等待的原测试复验 1 pass/8 intentional filtered。
- 私有 service 18/18、role-defaults 3/3、retest-ui 首次 5/7（2 driver errors，原红保留），私有修正后原两测试 2/2（5 filtered），不重跑其他绿。
- 原红10编号的当前目标 U/I 已有针对性绿证；I 若依赖合成模型/原生或 U涉及两实际构建，标 PARTIAL/具体边界；**完整正式通过数 0**。

| ID | U | I | 当前实际 | 其余边界 |
|---|---|---|---|---|
| M18-B003 | PASS | PASS_SYNTHETIC_TRANSPORT | 官方复制独立 ID/来源版，人工修改名称、SOP、实际配置模型；第一次 AI 预览取消后该请求来源不可保存、无新版本/Work/Run/task；第二次预览可核、显式采用及保存，创建时记录精确 proposal/source receipt，原官方模板完全一致，未执行 Work/授予运行权限。 | 实际生成草稿的授权模型、实际服务返回和打包 UI/E 未核；本组合成模型响应只验证真实 BotDraftService/作用域 IPC/SQLite 草稿与存储合同。 |
| M18-B005 | PASS | PASS | 实际稳定工作类型 ID/Unicode 规范化拒绝重复；两个模板复用，移除甲不影响乙/甲历史关联。真实全局/团队及项目添加成员筛选按 workType/model 混合准确；标签本身不改变角色配置。 | E 实际打包 UI 搜索、新建、复用、移除后筛选以及真实角色授权另核。 |
| M18-B008 | PASS | PASS | 跨真实工作类型/模型连续选3个候选，保留槽位，radio唯一负责人并保存；真实项目从团队模板选择跨筛选保持状态，只创建实际所选2个成员和明确负责人。原名/职责/Skill/零负责人无保存证据保留（当前新测试重点复验原缺 type/model）。 | E 真实打包 UI 多筛选、全部组合、保存重开；此前同版前序方法搜索和非法 lead 证据为旧快照历史，不能代替新包。 |
| M18-B010 | PASS | PASS_SYNTHETIC_TRANSPORT | P2 实际 AI 草稿取消和换源均无写入；显式 P1→P2 复制仅允许当前配置，独立 Team/group/member ID，当前本地SOP精确复制，具体B/旧规则/私有及团队记忆/Work不继承，P1所有数据及冻结快照不变。额外独立P3实际 AI草稿确认仅持有已选两模板且无普通 tasks、新模板。 | 实际模型授权及真实文本响应/E 与 M17-A078 跨业务实际能力待核。 |
| M18-B011 | PASS | PARTIAL | 实际项目添加同模板同名成员，两个独立 instanceId/sourceRevision；成员行可读 text/aria 完整 ID，reviewer候选也展示完整 ID；实际独立记忆和真实 role-directory 两个候选，编辑/禁用后更新。 | 真实同模板各自模型会话、能力额度及运行资源隔离未以原生验证；本组合成身份没有模型调用。E 待。 |
| M18-B012 | PASS | PASS | 实际全局模板无项目 reviewer 字段；两个同名同模型 reviewer 的实际 picker 文案含完整 ID，selected exact B 保存，工作规则显示准确 A→B；自身、他项目/空必要角色与错误资格拒绝，已冻结规则不改。 | 实际专业资格凭证、打包 App 生效时间/规则可读性仍 E，专业 gate 见 B067。 |
| M18-B013 | PASS | PARTIAL | 实际成员停用阻断后续预检、保留 A→B 和原接受冻结快照；启用恢复可准备；归档确认取消不写入、明确确认后实际归档，FK禁止删除被引用行，无静默换 B。 | B 正在真实 native 工作时不误停、当前实际权限撤回及新派发、原生确认窗真实打包 E；UI confirm 是 jsdom 替身。 |
| M18-B016 | PASS | PARTIAL | 实际 A 本地 SOP、类型、模型修订；模板和同模板 A2不变，role-directory digest一致且新候选反映；真实 team roleDefaults 保存及原作用域/资格拒绝、UI 选 A2 显式角色精确传实际预检封存，服务分别验证隐式 A、隐式错误 A2阻断、显式A2理由和授权、禁用默认不静默替换、新显式候选可用，旧 Work不变。 | 本轮真实 plan/SQLite/RPC 但 native actor / readiness 非原生证明合成；完整当前实际能力与 E 待。 |
| M18-B019 | PASS | PARTIAL | 实际 SQLite old/new 冻结模型/SOP和原历史不同；升级后旧 Work pane显示 frozen-original-target V1，新 Work latest-current-target V2；真实 scoped frozenMembers 校验原project/team/origin/sender、无Run返回 null，改旧摘要明确拒绝并不拿当前配置顶替，旧 actor freeze 与 live撤销合同绿。 | 旧实际 M14 native 会话/turn/binding/尝试在真实持续运行中的升级、实际撤权和新模型仍 E，合成 persisted identities 不算真实执行。 |
| M18-B068 | PARTIAL | PASS | 真实同版模拟旧 seed→绑定完整方法包升级，官方稳定 ID，旧/用户/复制/本地实例、记忆及 Work 均保留；原第二岗插入失败触发点原样重验全指针/团队不动(原旧红 changedPointers原非空，新为空)，新增最终团队模板插入失败触发点使全6岗、类型、内容对象、旧有效指针回滚，阶段 aborted，实际重开后恢复且幂等；显式实例升级不覆盖关系/记忆。 | 未使用两个真正打包构建、实际备份/安装/重启/物理 OS 或实际 v1/v2 迁移; U 有既有局部预览与显式新版但非真实两个构建；E/S 均待。 |

## 实际输出（原红、复验均保留）
- service: {'numTotalTests': 18, 'numPassedTests': 18, 'numFailedTests': 0, 'numPendingTests': 0, 'numTodoTests': 0}；stdout sha `a55d52b2b9a9e0476837fbc9e97451bbcf6c2be5643db7b80ca34b355556ca1c`；`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/service`
- role-defaults: {'numTotalTests': 3, 'numPassedTests': 3, 'numFailedTests': 0, 'numPendingTests': 0, 'numTodoTests': 0}；stdout sha `d65b76236097e91aea26287dc702e80163402f6e474c4ef68a27f7735a7f6d6b`；`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/role-defaults`
- retest-ui: {'numTotalTests': 7, 'numPassedTests': 5, 'numFailedTests': 2, 'numPendingTests': 0, 'numTodoTests': 0}；stdout sha `4ff37686a97a1285d7e6cee6e1f00ada8393caae1e3b1b4d79c50362a4a85c8c`；`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/retest-ui`
- retest-ui-driver-fixes: {'numTotalTests': 7, 'numPassedTests': 2, 'numFailedTests': 0, 'numPendingTests': 5, 'numTodoTests': 0}；stdout sha `ebb92097dff33d834144ffd3ca2055a3c59f092e64664c0c2ff208bca71ed100`；`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/retest-ui-driver-fixes`
- original-filter-race: {'numTotalTests': 9, 'numPassedTests': 1, 'numFailedTests': 0, 'numPendingTests': 8, 'numTodoTests': 0}；stdout sha `b0e3a625c4bb8b7d984fbfb23e404158820b5c12adab1461c3968d1028c3a0f2`；`/private/tmp/willyou-bot-development.g3HVpS/DEV07-B-retest/evidence/original-filter-race`

测试全部正常退出；专属 SQLite/fixture 临时目录由清理逻辑释放；证据/HOME/cache 留存供审核。未打开日常/真实 App、真实账号或外网。本报告不修改公共结果账。
