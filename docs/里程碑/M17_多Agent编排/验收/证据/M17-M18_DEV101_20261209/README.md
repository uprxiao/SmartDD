# DEV101（2026-12-09）· 公共计量、资格失败诊断与独立成员配置组

按用户再次确认的 M17 业务场景分组策略推进：共同前置先修，任何一条真实供应商/系统前置不成立即保留原失败、转其它自主组，不为这一条反复重发。原 R1.0 / T2.0 / A2.0 合同及 187 条不变；受控 I、真 App 局部、实际供应商与 S 分层，不伪造资格或全例。

## A005 · 真实导航修复通过，当前实际原生资格仍失败

在新独立 DEV100 实包环境执行一次原 E4；[候选严格离线 37/37](A005-actual-E4/evidence/navigation-behavior-preflight.json)、原 relay policy 36/36、流9/9、身份/清场15/15、工具及原系统谓词不扩展。[实际结果](A005-actual-E4/evidence/actual-result.json)：

- 同原 target 与主 frame、新 loader、两次稳定 DOM，只发一次 reload，屏障期间 0 Input/reattach；真实导航通过。本次实际未观察到空 URL，原空 URL 失败反例由新实际 helper 离线确定性验证覆盖。
- 实际独立 Provider/Profile/单一自建角色保存、真 Model Hub 当前连接 wy_ping HTTP200；资格阶段首个原合法请求实际发到供应商 HTTP400（响应原摘要、无具体错误分类），随后另一原生请求被本机严格系统谓词拒且未转发。保留原失败，不重发；真资格未通过，未进入业务 Work。
- [物理原正常退出](A005-actual-E4/evidence/coordinator-physical-close.json) App PID15090 exit0/0 renderer 错，relay PID14741 退出，三个准确监听及数据库 holder 已空。
- [独立闭库审计](A005-actual-E4/independent-audit/e4-independent-closed-red.json)：原数据库单文件同哈希、170用户表及30项基础安全指标，真实唯一资格 failed、stage 为真实原生普通回合1/7、原资格证据均空；38租约全部释放。实际群消息、正式Work/Run/Task/派发/Git皆0，原配置/源码/回执保全。原DB不打开，审计只读独立字节副本。现有旧资格失败记录仅阶段名，不能猜 HTTP400 的具体错误原因。

**A005 维持部分。** 本轮转其它 M17 自主组，不再运行 E4 或早期根；真实业务正向须有新的可核当前原生资格前置。

## A065 · 实际 Codex 计量接线修复及原完整本地 I

锁定已核官方 Codex 0.173.0 通知 schema（[DEV100 精确当前生成](../M17-M18_DEV100_20261209/A065-metering-review/current-offline-schema/ThreadTokenUsageUpdatedNotification.json)），新生产接线只读取真实已确认 driver 同 thread/turn、已持久 original dispatch/start、同原 clientInputId、唯一 host turn 与直接匹配的原生成功 terminal 的完整有限数字；普通 context 窗继续原 M14 逻辑。保留原 last 与累计 total 数值原件及逐帧摘要；对同 source/generation 的可核相邻累计端点做一次差额，重复不计。首轮无前序真实端点、缺帧、异常、旧绑定、多原输入等无法核实的始终未知，不能拿末帧 last 或反复 total 冒全量。不把 observed cumulative delta 当完整供应商用量或账单。实际预算关联准确 Profile/model/effort、原已发行 admission/operation 与 M14 terminal；原计量回执不覆写，迟到竞争原件追加唯一冲突并标真依赖待核，不重发/改变既有实际结果、授权、硬金额、资源或未知恢复。

[独立实际本地 I 三阶段](A065-controlled-I/evidence/) 使用实际生产 AgentRunService、Host/M14、SQLite、唯一预算与admission路径及明确惰性 synthetic 数值 carrier（不是实际供应商）：

- [原两个同线程原回合](A065-controlled-I/evidence/A065-01-fresh-two-real-host-receipts.json) 的两组真实持久累计观察 11→23、27→30，已核观察差额23/7、Work30；原 seal seq19/34先于 terminal20/35，同原端点、前序、真实 issue/settle 和 subscriber 证据，重复同帧/settle 不多计。
- [独立 Work 与原 unknown](A065-controlled-I/evidence/A065-02-independent-and-original-unknown.json) 独立另一 Work5；自建受控未知原回合的原 admission/预算保持 unknown/null，不重发。
- [迟到异值和原回执](A065-controlled-I/evidence/A065-03-conflict-and-retained-originals.json) 原A两次同异值通知仅一项冲突，原/依赖当前视图待核、旧 usage_json/digest 和业务终态完全保留，另 Work/unknown 不变，各金额/currency null。
- [独立闭库](A065-controlled-I/evidence/independent-closed-green.json)：原精确4 admissions/operations、4原观察/2 seals与1冲突，全部实际物理运行 closed、专用DB SHA保全。计量夹具的3受控准备WorkRun/attempt/委派占位仍为原合成运行/待领，不冒正式可运行业务队列或已收尾 Work；保全独立合成 unknown，不重开原根。0真实 provider/App/native资格，独立I正向通过。[持久回归](regression/final-focused.json) 在现行生产源码通过。

**A065 维持部分。** 真实来源非空原用量及同实际 Work/Attempt 的真实 E 仍缺。之前 DEV76 原估算/unknown 与真实页面证据不重复；本轮新生产 UI 仅准确显示原 native thread/turn、观察差额/前序摘要及待核，统计和金额不冒已收费。

## A011 · 真实资格失败安全诊断

E4 已证产品旧资格卡只有阶段而无可核错误分类。生产现只记录原宿主传输的有限首次失败序位、真实已配置传输 HTTP 状态或者无 HTTP 响应的连接失败，以及原宿主请求范围核验拒的事实；后续已知响应不覆首项。资格失败时可在原失败阶段附这些固定安全说明，具体供应商错误原因仍标未核；不保存 raw 响应、provider message、headers、真实正文或凭据。不改变资格判据/许可、unknown与原请求键保全、不给计划或实际任务发行新机会。

[本机合成 HTTP 400→403 实际传输回归](regression/diag-loopback.json)（7/7 全 suite，0外部），首状态400保留、后响应403、不保存合成隐私 sentinel 或 key；[真实本地资格服务回归](regression/final-focused.json) 失败原收据同键、可见有限诊断、无证据/无资格，未知仍不得重发。A011 真实全部独立项目、资格正向、硬 ACL/预算/E/S 原合同仍缺，不因诊断改判整例。

## 当前统一 DEV101 源码／打包及相关回归

- A065 独立测试源 candidate [371路径](source/DEV101-metering-candidate-manifest.json)，SHA 89d08e5a58a034db7dfdae41c8897da5e8c42231a627ba67b3fc8bea4738881b；加持久回归及独立失败诊断，最终 [372路径源码](source/DEV101-source-manifest.json)，SHA a437c5b7ae07aed7e501d287a94eaa7909f937574581b3e73f037b229dd0bede。
- 候选相关22文件698通过/2跳过；最终专项5文件160/160、独立本机传输7/7、最终完整关联23文件700通过/2跳过（[结果](regression/related-final.json)）、双类型检查退出0。子测试不计用户正式用例。
- [统一 DEV101 实包](build/packaged-hashes.json) ASAR f9118eac2a7c006c47c026d6a1ce1fa8d7f25d8a4871b399f16236368c9864b7；生产/实际源码/暂存逐路径准确，23项 main/preload、渲染新来源显示与安全诊断、旧补证和普通能力都在；6/6 native smoke。仅新隔离试验包，不安装日常 App、不发布。

## A007 · 新独立真实 App 多标签与原默认不静默替换

使用同一 DEV101 完整冻结实包、新空 HOME/userData，真实配置服务仅准备非被验收的合成项目、同一合成复制模板的两个同名成员 A/C，以及独立负责人 L；三人均未绑定实际 Profile，无 Skills/工作或原生权限。五个连续局部 E 步骤全通过；13 次经原准确 PID/birth/target/几何绑定的真实 CDP 输入，唯一正常 reload 后同原 target、两次稳定新 loader，无重附。保存和停用经过真实页面，不用配置 RPC 代替被验收动作：

- [真实局部结果](A007-actual-E/evidence/actual-result.json)：A 原 V1 只有 `author`；真实输入增加 `summary-note` 并保存，A V2 原输入/非标签模型推荐、Scope/SOUL/SOP、Skills、复核、其它原配置均不变。两个同名成员分别以独立实际 ID 定位，C/L、原模板及原 V1 不变。
- [真实工作规则候选](A007-actual-E/evidence/actual/03-actual-two-role-candidate-options-and-original-default.png)：`author` 下 A/C 各自真实候选，原默认 A 保留；第二标签只投影 A、没有自动新增默认。真实停用 A 后 C 保持有效，原默认 A 明确显示[原默认不可用](A007-actual-E/evidence/actual/05-original-default-unavailable-no-silent-config-substitution.png)，未静默选 C；第二标签无激活候选。并未执行负责人真实选择、原预检/新任务/原生授权。
- [正常物理退出](A007-actual-E/evidence/coordinator-physical-close.json)：App44561 exit0，两端口已释放，DB 无holder、无WAL/SHM。[独立闭库核验](A007-actual-E/independent/independent-postclose.json) 只读物理独立同字节副本，171表 integrity/FK 正确，47项安全计数全0，18个自造正文对象精确 SHA、原项目不变；38租约释放、1 plugin closed。原 App 与原数据不重开。

**A007 仍部分**；正向真实负责人自然选择 C/A、原合格 Profile/model/scope/版本实际 Attempt、真正当前资格撤回及已冻结旧 Work 缺项不能由本轮配置投影代替。共享 B011/B013/B016/B067 不重复增加用例数。本轮不修改确认原型布局或需求。

## A011/B006 · 本机真实 App 负向候选实际原红保留

新独立 DEV101、无真实钥匙的本机 Magpie 公开测试配置，唯一 localhost:3425 固定两阶段服务（预定一次 `wy_ping` 200 和一次首资格 HTTP400）。[冻结本机候选](A011-actual-local-red/evidence/safe-ready-manifest.json) 39+36 纯预检通过、仅两个已准本机有限路径、无客户端向上游路径或外部请求。本轮 App 第一步真实原配置通过，第二步连接首请求被测试服务原严格复合 envelope 判据拒，原实际连接 HTTP403、0 已准固定响应、0 实际资格，对目标负向页面未执行。[实际原红](A011-actual-local-red/evidence/actual-result.json)；[原严格闭合回环服务](A011-actual-local-red/evidence/relay-state.json)，明确 0 外部、0 额外重发，未给到预定400。不把测试服务拒绝误称供应商或产品的资格结果。

[独立只读根因复核](A011-actual-local-red/independent/expected-envelope-proof.json)：现行真实 `providerTargetForTool` 经本机公开 preset 对 Claude 连接选专用公开工具标识 `magpie-claude`；真实 `auth` API-key 走 `x-api-key`。原候选的纯 envelope 只接受基础 public literal，使用现行真实源码的纯内存 request seam 与未改原候选谓词，**确定正常预期连接形状在原谓词被拒**。原线上的复合谓词没有存 raw 请求，因此不推断其余字段或实际唯一命中条件；不改变已有安全判据，不重试原根。本轮未验证真实诊断 UI 的 HTTP400 展示。

[原正常物理退出](A011-actual-local-red/evidence/coordinator-physical-close.json) App53617 exit0、relay52932正常关闭、三端口和DB holder清；[独立闭库](A011-actual-local-red/independent/independent-closed-a011-local-negative.json) 170表，FK0，quick check ok；唯一 provider 真实一次403、secret_ref null、0 profile/资格/任务/Work/预算及权限作用；同原物理数据 SHA 未变，审计只读副本。原失败、独立确定性原因和阶段界面安全证据保留，原 A011 与 B006 均仅部分。后续若新独立的本机负向候选按现行明确公开标识验证，仍限原两响应、无外发、其余未知即停止；不以本机合成响应通过当前真实供应商资格。

## 本轮结论与下一组

无新增整条正式通过。现行 M17 优先继续执行恢复等可自主业务，真实供应商/资格前置未成立的 A005、A007 后继与 A065 真实来源一并保留，新的合格前置才能推进；依赖实际专业 Git／软件独立验证的原范围不缩减。所有人必须参与的认证和系统特殊验证仍集中最后。不是新版本发布或安装。
