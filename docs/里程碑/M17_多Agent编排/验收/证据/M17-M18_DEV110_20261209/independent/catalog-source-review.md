# DEV109 · B006 配置目录缺口／独立设计复核（未运行 App/CLI）

## 原合同与已证

M18-B006 A2.0 U/I/E 三步：①真实本机纳管方法及实际可用 Profile/目标 model offering/effort 可查选；②两实际方法挂载、移除一项、保存重开与原版本；③真实不可用项及预检原因（不自动下载、授予权限、不换模型）。C4 不允许合成 Profile、仅目标参数或旧试用结果冒实际 offering/能力。B007 的六岗 manifest/唯一目录/自建修改另判。

- 已公开 DEV17 B006-local/result.json 的四步全绿（真实全局方法、两合法包搜索挂载、V1/V2 移除历史、重开、选中包真实失效提示；三次正常退出）；DEV107 已公开原生筛选真实可见控件通过，但没有真实登录 Profile 可用及 offering/档位正向。唯一账仍“部分”，旧方法步骤不重新制造失效包。
- DEV109 本轮独立官方 Codex 登录及普通 M14 合成回合成功是新的真实前置，但不等于当前打包 App 自己建立可用 Profile、真实目录选用或 M17 受管资格。不得用测试 SQL、旧会话、凭据复制或改保护来补证。

## 阻塞 A：隔离检测不是自动授权

DEV108-source src/main/launch-env.ts:108–128：SMARTDD_CLI_HOME 是 CLI/Skills 的显式 scoped home，传给子环境 HOME 并去除控制变量；不变更 App 的 OS/safeStorage HOME。src/main/index.ts:157,246,253,421,441 同时用于 AgentTools、Skill/MCP 发现、browser workspace、内置能力安装。它不是只读的“登录目录”开关；用旧授权 HOME 作为整个新 Skill/Browser 根可能改变旧独立资源。

实际调用：
- index.ts:246 new AgentToolService(... probeLoginStatus: !process.env.SMARTDD_CLI_HOME) → agent-tools.ts:100–116 自动/重新检测，:132–145 custom path 都到 :170–195 inspect。
- 独立 scope 下正常 --version 后直接返回 installed/version、login=none，**不会做实际 CLI login status**。UI agents/agent-editor.tsx:86–92 登录选项禁用，agent-controller.ts:12–13,24 对应真实配置入口，agent-service.ts:178 保存明确拒绝实际无登录。
- profile-launch.ts:79,192–194 login 才保留原 CODEX_HOME（否则受管 provider 独立根）；applicationChildEnvironment 传合法 scoped 原变量，并不把已存在登录变成 App 能认的资格。

**当前实包没有可合规直接取得上述真实登录 Profile 的隔离路径。** 保留现守卫。若产品日后增加正式独立账户配置路径，需独立明确授权、准确身份和隔离目录，官方工具自己给出 status；只报告非秘密 login/installed/version，不访问/搬移认证资料，不让其他工具继承授权，并严格取消/窗口生命周期/账号变化处理。现批不设计或启用测试后门、环境开关绕过；也不启动任何 CLI/App。

## 缺口 B：真实订阅 catalog 未接入 Bot 配置

1. agent-service.ts:135–144,161–182：login Profile 正常以 CLI 自有目录为准，DB models=[] / defaultModel=null 是合理既有契约（不是应填假的数据）。useAgents.ts:14–20 只读取实际 configs/providers/tools。
2. config-editor.tsx:32,69–78：当前以静态 p.models datalist、自由文字 effort；Profile切换会把原目标静默改成 default、models[0] 或空。对于真实登录Profile，即使账户可用，实际 model offerings/effort 仍不可搜选，而且丢失原官方推荐；对于其它Profile 缺目标也发生自动替换。此为原 B006/B007 产品正向缺口，不是纯夹具失败。
3. native-qualification.ts:56–75 的 observeBotProfile 同步只认可 p.models/defaultModel，并有 provider availability/effort、login 检查。native-profile-qualification.ts:49–53 当前仅已核 API Claude provider 宿主专用范围具真实资格入口。读目录确认**不能**当实际 native 权限、角色、压缩或方法使用；配置 service referenceIssues:144–150 的 model-unverified 明示待核仍保留。现阶段不改 M17 受管 admission，也不要写假 p.models。

### 复用现有 M14 正常目录路径（最小真实配置修复，非 qualification）

- renderer/features/agent-tasks/agent-model-picker.tsx:17–28 的 modelCatalogQuery(scope,profileId)：既有 TanStack 查询、按 scope/profile 键；loading/refreshing 轮询至终态、retry false。全局模板使用现有 {kind:'standalone'}，真正项目/目录明确时可用已注册 project scope；不能让 renderer 指定任意 cwd。普通 M14 schedule 文本优化也用 standalone。RPC main/core/agent/controller.ts:41 → wiring.ts:413–431（available、profile/registered scope检查，standalone主机userData）→ :398–411 readSubscriptionCatalog → subscription-catalog.ts:39–56,76–147（真实scope、账户/CLI/配置身份缓存、确认结果与fallback区分）→ drivers/codex-catalog.ts:21–27,38–78（原生 account/read refreshToken:false、model/list 已支持 efforts 字段），不是 Work/Turn 生成。
- 共享数据 shared/agent-model-choice.ts:20–31,80–104 已提供 AgentModelScope, AgentModelOption{id,name,efforts,defaultEffort, resolvedId?}, AgentModelCatalog.status、providerModelOptions。非订阅 source 可保留合法已配置 provider model/offer availability 与精确档位元数据；Antigravity 有现成 catalog 分支，实际请求仍需对应授权/可用。
- 建议先复用 query 和数据类型、抽局部 Bot target picker，而非直接复用整套 M14 选择器默认策略。M14 agent-model-picker.tsx:105–154 有执行器默认项、推荐 medium 及 Claude 默认回退；resolveModelEffort 本身也有 fallback。Bot 的已确认角色目标不能被这些普通会话 UX 改写。保留当前原型「本机 Profile／目标模型／目标档位／Skills」布局即可，增加真实目录搜索与已核枚举行。仅用户显式选项才改 draft。
- 选 Profile A→B 仅改 profileId，并**保留原 model 和 effort**，显示其在新目录是否存在；新空目标等待真实选取。不把目标自动设为默认、不自动降 high 到 medium 或 null；切换明确的新 model 时原 effort 不适用要清楚展示，需另一次显式选择（或用户明确选其“执行器默认”，不能冒 exact required 档位）。
- ready 才允许宣称目录确认；loading/refreshing/unavailable 可以显示旧项供辨识但须明确待核，禁止当新可用选项或自动回落。真实目录返回同名/别名须用精确 offering ID 与原 effort 枚举，不能合并成模糊好用。退出登录、切换Profile、账号/配置变更时取消/失效旧查询；沿用 useAgentToolEvents reset，防旧选择保存回写。只根据当前合法 Profile 和本轮返回，不能将原始原生/system/账号内容发送到 renderer。
- 读目录与真正资格验证分开；只显示“目录已确认/档位有或缺”，不调用 botNativeProfile.start 或任何实际模型生成。保留 NativeProfileProbe 原显式双确认与拒绝。若现有 observeBotProfile 在真实登录目录成功但 p.models 空情况下显示“未登记目标模型”，可在独立设计中使用严格同scope已确认目录观察，或明确区分“目录已确认，当前受管资格未核/不支持”；不得直接把实际目录映射成 ready native。首批可保持 admission 代码不动，不能宣称完整 M17 Codex 受管。

## 可立即独立写的 U 红/绿建议（受控接口，绝不冒实际账号或 E）

在 src/renderer/features/bots/bots-workspace.test.tsx 现有 m.profiles / m.registry / m.nativeProfileStatus 模拟边界，或新增精简 BotConfigEditor jsdom 测试（QueryClient + 假 agentTasks.modelCatalog 仅合成目录，使用真实组件交互），锁四条：

1. **真实来源线路 red**：合成 login Profile（models=[]/defaultModel=null，available=true）和 controlled catalog [{id:'fixture-sol',name:'Fixture Sol',efforts:['low','high']}]。真实 UI 模型 tab/按钮选Profile、搜索 Fixture 应向当前 scope/profile 发正常 catalog 查询并显示 exact model ID＋两档；未 ready 不得显示为可用。旧组件不查接口/无选项，明确红。显式选择 fixture-sol/high 后保存回调必须精确 {kind:'profile',profileId,model:'fixture-sol',effort:'high'}。检查无 generate、nativeProfileStart、task、provider 增建或其他权限动作。
2. **no silent fallback red**：以现已确认 recommendation/原 Profile 目标 fixture-required/high 为输入，换到另一个只列 fixture-other/medium 的实际关联配置（合成）。原目标原样保留，显示 offering缺失，effort不通过；未用户明确选择，draft 不变，不静默改成它的默认/首个/medium/null。另证明用户明确选其他合规值才改；已保存 V1 不变。旧 Profile onChange 有具体错误 fallback。
3. **合法原值与局部缺项**：当前 catalog 同精确模型仅 medium/low（无 high）时，以原 high 继续显示缺档原因，不改变为默认；unavailable/refreshing 即使附旧 models 也不视可用；late A 响应到 B、Profile消失/退出登录时不变成 B 结果，不保存被冒认。正常合法 provider model/effort及已选外部模型可查 source，保留现有不可用显示。测试只合成 RPC 结果，无实际 CLI、网络。
4. **不产生资格或无关行为**：readOnly 历史、原官方推荐 seed 无自动配置/版本变化；真实UI保存的只是目标 model+effort 与方法引用，NativeProfileProbe 仍单列当前未验证/不支持，不触发 start。保留旧方法选择/移除/版本、原官方六种+唯一团队、B001普通入口及 M14 picker默认规则的现有回归。B006实际 U/I/E 合同不变。

## E 后续最小顺序与停点

在已有真正受权的新隔离 App 能合法取得当前真实登录Profile且 catalog 正向后，方使用真实 UI：Agent设置检测/创建其独立Profile→Bots 私有复制（原官方不变）→模型与Skills，搜索实际 offering及所需 effort（只目录读，不新模型生成）/主动选择；真实两个合法官方包（DEV17方法步骤可复用并保留旧原件），保存 V1，实际移除一项 V2 并正常退出、重开 V2，查原 V1；实际缺 offering/effort 或旧不可用方法，观察准确原因，不自动回退/下载/权限；仅本轮合法 native菜单的系统选择经前台准确身份/正常工具操作，纯页面用CDP。

当前两项产品缺口未修且资格仍独立，**B006保留部分，B007保留部分；本轮不启动空账号驱动，不重复DEV17旧步骤，不增加通过数**。本文件为只读静态设计与测试建议，不是已通过的U/I或E。
