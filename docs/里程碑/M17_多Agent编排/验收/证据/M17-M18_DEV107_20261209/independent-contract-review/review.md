# B003/B010 独立只读复核及最短共享前置（A2.0）

依据唯一联合执行账及 M18 原 A2.0 C0/C1/C4 与 B003、B006、B007、B010。分支 `feature/0.1.8`。只读正式文档、已公开安全归档及当前相关源；没有启动 App/CLI、供应商、外部网络或读取认证/真实业务，不写生产、公账。`source-continuity.json` 精确记录 SHA：15 个 draft/provider-client/official seeds/configuration/team/UI 路径在 DEV40b→DEV106v3 与当前只读源完全同字节；B010 复制路径的 team-service/project-bots/library 与 DEV25 同字节。实际目标包仍须协调者按当前最终构建核查；旧包证据不假称新构建实测。

## 1. 原四例判据与独立裁决

| 原用例 | 已有真正证据 | 真正剩余及能否整例 |
|---|---|---|
| B003 U/I/E（复制官方研发经理，名称/SOP/模型；首次实际草案取消；第二次实际草案采用保存） | DEV07 U/I；唯一账引原实际本地复制 E；DEV40b 真实 Opus 返回有效六字段 JSON，原 key 去重，原异意图/owner 拒，实际预览取消无写；DEV40c 另一新真实 Opus 草案显式另行保存、唯一 local V1、重开原 `draftSource`。DEV40b 实包无供应商禁用/取消只属负向 E。 | **尚缺同真实复制编辑器的正向 E**，尤其实际选 Profile/模型、两次新真实草案、取消无版本、采用仍未保存、真实单次保存，原官方 ID/版本/正文摘要不变，复制来源和原 AI receipt 同时持久。严格完成后可以归整条，无需再加 Native 执行资格。 |
| B010 U/I/E（项目 P2 AI 草案不确认；复制 P1；确认独立项目实例） | DEV40c 用户明确限定官⽅目录实际 I，真实 Opus complete/准确缺角色，取消0团队/Work/Task；DEV25 真项目 UI 原生选精确 P1，选 L/A/B 唯一 L，确认独立 Team/group/3实例；第二次真App仅重开、P1原冻结状态/记忆/历史不继承。 | **只缺真项目 P2 来源=AI 辅助草稿→实际选择模型→生成完整待确认草案→取消→P2仍无 Team** E；全局团队模板面板并非原项目入口。新E通过且当前复制/历史源连续可与原DEV25步骤2–3归整例，不需重开旧库或再发旧请求。若新P1真实完整合成前置已备，也可在同新项目实际复制以加强，不是把已有E反复跑。 |
| B006 U/I/E，C4 | DEV17 实包原 grilling/how（方法 ID准确）搜索挂载/保存V1/移除how保存V2、重启/不可用原包展示无替换；DEV35 实际Opus目标、错model/effort明确不回退，未成功完成正向保存；DEV102 是本机固定测试传输，资格安全失败403、0资格，非现网正向。 | 可共享本轮真实 Profile/模型选择、真实 Registry 版本核对及原不足项的 UI，已有两方法挂载E可核源继承。**草稿 API 成功不替代 C4** 的真实 offering/effort/有效 driver、必要方法加载/权限等原缺项。若只实际草稿连接通过，无当前原生所需证明仍留partial。原例不应另发正式Work充数。 |
| B007 U/I/E，C4 | DEV39 真包唯一官方团队/六岗/真实27完整方法包107文件、来源/版本/许可/主辅条件及配置目标 hash；无 provider/native/任务调用。原缺项/不可用展示及本地copy有旧局部E。 | 本轮可共享官方六岗全 UI 模型和 method 资料逐项查看、缺模型/档位/必要包显式不足；B003 经理副本选其他真实模型、加一个新自建工作类型后保存可覆盖原步骤3（只在 B010 已取消、B003首预览取消取证完成后作此写入）。未证真实运行 offering/effort 与方法必要适用资格不得外推全通过。 |

## 2. 当前真正官方绑定（代码实际安装配置，不是账号实证）

`official-seeds.ts:20–36`/D41 R0.3/DEV39 同一六岗目标：

| 岗位 | 推荐执行器 | 目标 model | effort |
|---|---|---|---|
| 研发经理 | Codex | gpt-6.1-sol | high |
| 产品经理 | Antigravity | gemini-4-neon | medium |
| 主架构师 | Codex | gpt-6.1-sol | high |
| 独立架构师 | Claude | claude-opus-5-5 | high |
| 研发工程师 | Codex | gpt-6.2-sol | high |
| 测试工程师 QA | Codex | gpt-6.1-sol | high |

均保存 `model.kind='recommendation'`，无本机 Profile ID/账号/订阅硬绑定；安装不建供应商、Profile、凭据、项目实例或权限。旧 DeepSeek 不是此六岗的默认研发目标。DEV39 真实安装核定27包（技术写作方法 `product-requirements-writing` 1.0.0，项目原创，3文件，digest31864db0…，autoApprove=0；不是包装占位）。D41 当时目标目录列出的 Profile 名称不代表现在实际租约或费用。DEV34/DEV40 安全归档证明当时独立 Claude provider source `claude-opus-5-5` offering available、reported high，DEV40 实际返回该型号完整草稿；**不能证明今天独立合法连接仍可用、真实原生档位/方法加载/权限、当前其他 GPT/Gemini 账户或计费状态**。不复制该历史 Profile ID/credential/旧业务或复用原 canonical request。

## 3. 发送边界及必须采用的顺序

已归档明确授权 DEV40c `user-authorization.json`：收件方仅此前已授权 Model Hub；6 个真实官方模板的 `id,revisionId,name,description,roleKeys`；此前原审查拒绝零发行保留。不得发送 SOUL/Scope/SOP、Skills 正文、凭据、真实业务/项目、项目成员数据或记忆。原 I 真实一次完整结果、已知终态，不是此次新请求。实际草稿所需用户输入只用本轮全新无害合成职责描述及产品固定无工具 JSON Schema；B003 的 `kind=bot` 只发本轮描述/固定 schema，**不含复制原 config 正文**。B010 的 `kind=team` 代码 `draft-service.ts:36` `listTemplates()` 明确取**全部 active**模板、上述5字段（configuration-service.ts:170），不是官方过滤器。故：

1. **先 B010、后 B003 保存**。新独立 HOME/userData 只存在实际安装的恰六官方 active 模板，无任何其他 active local/copy 模板。P1 若需布置，使用已有六官方模板创建正常独立项目实例；实例/项目历史不应成为外发目录。新安装 current revisionId 可以不同于旧 I；核实际六模板身份、版本和最小投影 SHA，不能盲用旧 body/catalog hash 或为赶进度修改服务。任何额外 active 模板、非已授权 data/recipient、实际连接或安全前置不符，停在生成前；不得借归档上游认证、临时传输或替代路径绕授权。
2. 三次**互异新意图**才是原完整 E 最小量：B010 一次 preview/cancel，B003 一次 preview/cancel + 第二次 preview/adopt/save。真实响应必须是同 Profile/模型、完整终态且严格 schema；等待当前实际预览，不在pending期间补发。同键未知、原拒绝或结构失败保留现场、不换键重发。费用用户未设上限不等于数据范围/任意新调用授权。
3. 原真实 Profile/模型仍须新独立环境通过正常产品设置/使用且真实可用。`BotDraftService.produce` 要求 available、source='provider'、exact model membership、provider offering availability available；登录订阅不自动用于草稿，不能用合成配置冒真实连接。纯草稿无需启动 `NativeProfileProbe`，避免为配置/生成额外计费和角色执行。若需要本人安全输入/登录则只在该前置确实欠缺时最后处理，不请用户发 Key。DEV43 原窗口准确visible匹配0 未发原生输入，保留原缺项；DEV88 后续其他真实选择曾按精确稳定窗口成功，不意味着本新场景自动成立。新场景先核准确隔离App/target/前台/真实控件；不使用 DOM 值或 RPC 代选；未知窗口/失焦/工具拒停。

## 4. 一轮真实App前可完成的离线准备和实际最短动作

* 锁当前最终真实 package/asar、源 manifest、独立 root/HOME/userData 与实际进程/target守卫。正常真实官方分发初始化，核6种子/1团队/27真实包，提前定义只读参数和安全业务表/原 ID/digest 快照。只能用新普通合成项目和资料，原DEV25/40失败、未知、旧库一律不重开。为 B010 只读准备 P2无Team；需要完整双项同根时预先生成合法 P1 项目已有原历史/记忆（可复用已审新 fixture 方法，不复制DB），禁止任何在途/未知，禁止添加非官全局模板。先核 0实际 Run/Task新增、0权限变化、正常元数据启动差异分离。
* **B010** 真实进入 P2 项目团队 `TeamCreator`（`project-bots.tsx:53–65`），真实「来源」选 AI 辅助草稿；`[data-testid=bot-ai-draft]` 中真实选「草稿实际 Profile」「草稿实际模型」，输入新合成非研发职责；生成唯一已知完整结果。观察待确认草稿、实际model/原key摘要、仅真实目录引用/缺角色（若明示没有合适模板，应为空选择/lead=null），无新Team/实例/Work/Task/权限/全局模板，不采信模型自述。点「取消草稿」，原表单无采用保存，P2仍无Team，前后原业务完全同。已有 DEV25 原复制E仍成立；若做新复制，须实际原生选择本次合法 P1、核成员/唯一负责人、确认一次、核独立ID/旧记忆/具体B/Work不继承。禁止复用旧动作。
* **B003** 真实全局 Bots→官方研发经理→复制。填合成名称/SOP；真实选择其他明确可用 Profile（例如符合实际授权和 offering 的 Claude Opus，不能只靠 default），确认精确 model/effort。AI辅助①输入本轮纯合成职责，实际完整待确认草稿→取消，原草稿source不可保存且无新版本；原复制表单值保持。AI辅助②另一独立合成输入→实际完整待确认，观察model/原key/摘要→「采用此草稿（仍须保存确认）」后仍0写入；可明确修改最终合成名称/SOP保证原手动编辑判据，保留实际已选 model。必要共同B007局部此时才加一个独立合法新工作类型。单次「创建副本」；只新增1独立模板/V1（如加类型另记唯一合法类型），`origin.kind='copied'` + `sourceTemplateId/sourceRevisionId` + `draftSource(requestId/profileId/providerId/actualModel/contentDigest)`；源官方6和原1团队固定。实际 AI original contentDigest 与人编辑后最终 configDigest 分别留，不能混同。真实返回官方模板核原版本/原摘要，关闭同新隔离App，再安全只读重开已终态原副本确认来源（如果原合同/证据需重开；不重发草稿）。
* C4 只做同授权的真实本机配置读/选、UI 展示；不因本轮草稿 I/E 正向就声明 Native、技能加载、权限或完整 B006/B007。安全边界及原接受失败不得为了归账放宽。

**归账结论：** 现原四条仍 partial。本轮如真实三次完整无工具草稿并且 B010 P2 cancellation、B003 真实复制保存等上列 E 全证，预计可闭 B003/B010 两整条（已证原 U/I 和 B010 复制 E 继承）。B006/B007 只能共享实际配置局部，C4 缺项须按实际资格/来源/状态另核，不自动加数。若无法成立当前真实授权前置，保持原缺项；不多开 App 或重复原拒。没有任何新测试或外发在本只读报告执行。
