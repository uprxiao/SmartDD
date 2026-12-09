# DEV32a 独立真实 App 执行证据复核（Agent A，后验只读）

**结论：** 准予归入当前版本的真实普通群答疑、同原 M14 载体与实际会话延续、旧未发行故障排空、已选 Opus Profile 实际资格探针、真实双工具读取及稳定成员槽的**部分**证据。**新增整条 A2.0 通过数为 0**。有一项真实页面状态表述不一致（见下），三张群答疑截图也不是彼此不同的可见状态。未打开 App、未再次调用供应商、未读密钥/复制原 DB、未编辑公共源码/索引/结果账；目录仅保留独立报告。

## 1. 源与实际包

- HEAD e62c1a7f1a3d3fcc32801f173ac6860bd860e055；DEV32a manifest SHA256 `9b29bad16f66b496c6e48b6a9420fc25ed995a1b433e40ba8ae829a099cee290`。私有实际冻源 **315 overlay +19 批准资产 全334路径重新读字节核哈希，无差异**；前一版333亦复核。两版恰8路径改变，逐绝对路径/旧新digest见 audit.json；同 package overlay 和 staging receipt 精确一致（已记录核334、无额外变更，非本次重写共享索引）。
- 实际 WillYou.app asar `c512849d493b8b9fd390b9b40a4faa15152459dbab08070941c224a529ec1889`、可执行文件 `4520ea40a8d89b00454ce1f438c6ad2035a091058b3195e2d495618dd9560bc7` 自行重哈希；实际 result、app-run hash receipt、原两个 packaged 启动路径、同物理隔离 userData 一致。build/app-driver/owner-retest exit均0；typecheck 记录有 node/web 顺序命令及无报错输出，但此处未独立重跑或读取单独退出码。
- 原选定测试先各有1红：host hook 10s timeout / group test 5s timeout；两条原 JSON 与 console 保留。exact retest **2 passed、0 failed、153 skipped**（两个独立实际服务测试，非155通过；非整例 App/S）。未重跑测试。
- 原隔离 DB 物理 dev=16777231, ino=431999263, bytes=3416064，前后mtimeNs一致，无 WAL/SHM；只读 immutable + query_only。仅对明确合成业务、原真实身份/回执、资源安全元数据取证。app_secrets仅计数，不查询其字段值、不 hash 整DB、不导出/复制。原 DB 未动。

## 2. 旧失败和真实恢复（逐原件保留）

| 原证 | 事实（不是追认原红成绿） |
|---|---|
| DEV32-real-group/result.json | 直接实际供应商配置前置“无法接入供应商，未完成保存”，原 App 正常退出0，尚未取得资格。 |
| DEV32-real-group-bridge/result.json | 独立合成 Profile＋实际连接一次200的前置已保存；未核资格的问题原本受阻，检查空 SQLite JSON 的测试驱动报 SyntaxError，不是证明该业务负例失败；原 App 正常退出0。 |
| DEV32-real-group-bridge-resume/result.json | 原 blocked 恢复查证、旧实际资格；真实普通问题仍被前发行 gate 拒（CDP target closed，原退出未确认）。旧合成资格27请求（20×200/7×400），群请求0；旧实际 owner mismatch 原记录、CLI/bridge启动及排空和原 OPEN_FAILED 均留证。 |
| DEV32-group-ownership-diagnosis.json / process-cleanup.json | 原消息 66e32936…/Task 732222cb…/turn 038044de…，owner 5478ec59… 与实际 gen1 run owner 14537db4… 不同；原 state unknown，runId/issued_at空；原终结seq13 failed/OPEN_FAILED，无 turn dispatching/started/native issue，没有最终回复。旧 App/PID 清理事实保留，原正常退出仍未证。 |
| DEV32a 同原 DB | 原 blocked e542365d…仍无法发 Task/turn/admission；旧失败与原留存键未重发，按 `m14-turn-terminal:038044de…:13` 精确原事件+原终结identity重算，实际原 halt/未发行、owner已排空后 release seq21。原 drain sha f75cdd199e0485bebef867809e57b125b6336008b025318a4dd4f80d4e1ba705。不能把失败消息写成成功。 |

原、当前 qualification及全部4条 admission 的 proofDigest、canonical outer drainDigest均独立重算匹配；更内层 native drain contract 以 frozen authority 的实际 terminal identity及进程生命周期重算：原无发行 hash 契约和新3组实际闲置/CLI＋bridge 当时active的 attach/end时序一致（当时不是进程退出，最终正常退出才全变为 exited）。历史 run/owner不假设或重写。

## 3. 三个不同的实际新普通群问题和原会话

实际打包 UI 的原已录驱动通过“普通问答/真实 textarea/发送给团队”，并以只读 IPC/SQLite核业务真源。不是直接调用业务发送 RPC 替点击。当前实际5消息：1未资格blocked、1原前发行failed、3新已答；同1 hidden M14 Task、同1 agent_binding、同一项目/团队/群/稳定负责人V2，与原失败同原载体。老 M14 carrier 在独立真实私有目录，dev/ino匹配；legacy tasks 携带 profile/native columns为空是正常，实际 driver/profile/session真源为 agent_bindings。

| 新问题 | 真回复 | 实际 generation / turn / trace seq | 原读取实际字节 / release |
|---|---|---|---|
| cf7625d8… 观察4，应有7 | 差额−3件 | gen2, ac810ebe…；issue33、current40、input43、terminal47 | 117 UTF‑8 bytes 完整，release48 |
| 4bf4e8ea… 6−4 | 2 | gen2, c5209daa…；issue54、current58、input61、terminal65 | 68 UTF‑8 bytes 完整，release66 |
| 7c21e003… 8+1（真正重开后） | 9 | gen3, 38dac27d…；issue80、current84、input87、terminal91 | 68 UTF‑8 bytes 完整，release92 |

每条实际原 request 和 user input 与群问句逐字节对应，native current-read 后 input-read 关联正确 receiptId，精确 task/run/binding/generation/session/nativeTurn/turn、group-context 原合同ref和 group-question 原材料ref/hash/offset0/complete/full-read/总bytes/当前原证明一致；6真实工具执行和读取（仅实际 MCP 两名称），最后原 assistant_message item 原回复匹配已录只读结果。第三次实际 App 启动后 native session `c64afe5c-ba81-49ee-b20c-f58bba116457` 与原 gen2相同，binding `e81e6280-cc37-49fd-85b5-e7f637f15e2d` 相同，新的 gen3 run/owner/不同业务 turn；native 局部 turn suffix ":1" 重用，必须组合 generation/run/binding 核验，不能只按 suffix 判重。原 queue顺位1–4同稳定成员、前释放不重叠新发行。0 Work/WorkRun/execution attempts/delegation/application_invocations/agent_requests；该组不是实际研发，也不证明跨 Work 并发。

**页面实证缺点：** 3张 group PNG **SHA完全相同** `889767cdd1390657e8e63ad747cdc1e41583324e6c8a66f79eaa347ffa10939a`，滚动停留顶部，只能视觉独立看清 blocked、原失败及第一新completed卡；不能把第二/第三的截图计为彼此不同的可见业务证据。截图确切显示失败和completed卡仍标“等待资源”，但同卡 detail 为实际 failed/completed，DB admissions均 released，已无占用。在 frozen `src/main/core/bots/group-service.ts` view 中，无论实际 turn 状态如何，state:actual?'queued':row.state；`src/renderer/features/bots/group-messages.tsx` 直用 Status m.state，common.tsx 映射 queued→等待资源。应保留原消息接收事实并单独投影真实回合/实际排队/终结状态，而不是把终态仍显示等待资源。此为真实呈现不一致；独立观察后不改产品、不伪造修复。

## 4. 实际资格与系统夹具边界

- 新证明 request `4b8708a8-ea9d-4033-82fa-e83462e57982` evidenceDigest `213094bd118c5d34f4cc5523d589b659377801e4ef585f193c5c7caa063bb1f0`。原资格4cbf9f5d…仍为历史 verified；同实际 Profile ID be4eca3f…/Opus5.5/high/CLI2.1.334，host contract 更新（7f5b…→3e9e…），实际新 gen2/3 launch 及工具/admission 只用新proof。UI截图原确认文案、实际计费提示和 restricted host qualifier 成功原回执（213094bd118c）可核。真实资格合成样本有同一原生会话自动 403457→57000、手动122421→1995，4页/7回合/4提交/12读取、postEventReads/effectBeforeCurrentDenied/restoredSession true，**invalidatedPriorRead=false**；两次原 probe exit只据原记录 true，未取得其独立PID证据。不得由此推断真实旧读取失效、三类 driver、Flash、真实项目ACL或写/提交/正式研发安全。
- 当前实际授权外部代理交通35：资格26（20×200、**6×400**），新普通群三次各3×200；同选定 Opus/档位/实际消息endpoint；HTTP400保留，不假称所有请求成功/知道账单。本次后验不连接代理/供应商或重复支出。
- 真实系统安全存储前置是明确合成接缝：仅本轮私有 App 的公开假 token roundtrip/其他拒绝，外部测试代理持真实授权凭据；实际密钥未入 App/子进程/隔离DB的真实性边界由原 fixture 定义。原启动2次各 publicRoundTrip/rejectsOther=true、cipherRestored=2/proxyClosed=true；对真实 macOS 钥匙串/安全存储及无代理直接供应商连接不具完备实证（原直接保存失败仍在）。这不否定打包 App 实际业务/实际 Claude SDK 和供应商回执，但不是系统安全端到端，不超已核只读宿主资格范围。

## 5. 原正式 A2.0 边界（不改变现行合同）

| ID | 新证可归部分 | 仍缺 |
|---|---|---|
| M17-A001 I/E | 原 M14 hidden载体实际复用，不是新执行系统 | 原普通非Bot Task 自然委派两实际子Task/历史/入口；本组不能替 A001。 |
| M17-A002 U/I/E | 步骤1负责人实际群答复＋无正式 WorkRun；保留初阻塞和失败 | 明确研发目标、真实经理/PM准备/成员交接、澄清/确认稿、未确认Git及取消草案。 |
| M17-A048 U/I/E/S / M18-B041 U/I/E | 同稳定成员普通群队列顺位、发行/排空、原会话跨重开 | 多 Work、多修订实际排队/另一成员真实并行和成员UI，不推断实际峰值。 |
| M17-A058 / A064 | 实际 App 普通群原会话重开/旧故障及新问题 | 原受理确认 Work 手动继续/未发原键、W1/W2独立继续取消及普通非Bot恢复；不是整例。 |
| M17-A063 I/S | 原实际 owner mismatch及之前 unknown→精确no-issue terminal＋原物理进程排空，actual broker adoption U/I复验 | 本次不是两个同库活动旧/新真实宿主竞争＋另一不相关进程/手动Work继续。 |
| M17-A088 U/I/E/S | 选定实际 Claude 启动通道/指纹/证明、三题真实 current/input read 和原模型回复 | 三驱动、实际经理准备/作者评审/真实业务动作/静态完整角色、原普通对照与负例。 |
| M17-A090 U/I/S | 仅 Opus 源配置真实手动及同轮自动压缩+保续/再读/原resume，限定合成资格 | 独立 Flash、真实架构/研发、旧读失效/越权写提交和真实S权限等全判据。 |
| M17-A092 U/I/E/S | 仅 probe作用前当前读取拒绝与当前读取 | stale invalidation未证；旧权限/未知、无通知、重复事件/真实业务作用/他 Work。 |
| M17-A095 U/I/S | 原模型未核 blocked、旧host proof历史、新host proof实证匹配继续 | 全实际driver/profile/provider/权限能力矩阵、漂移/负例、普通及第四扩展实证，不由标签继承。 |
| M17-A104 U/I/E/S | 三份实际合成群问题完整读取，关联自身回执/摘要；非hash-only | 实际批准材料 p/q、多版本/同绑定可复用、换绑、过期及强制全文/旧待办与ACL。 |
| M18-B020 U/I/E | 步骤1普通正向和未资格负向、经理真实无Work、群保持 | 歧义/否定、两个明确目标独立Work/会话/聚焦与完整UI（非本轮）。 |
| M18-B021 U/I/E | 实际群入口真负责人；无正式研发 | 本例指定材料/需求澄清与真实PM/专业交接/确认稿，普通算术不能替代。 |
| M18-B071 U/I/E/S | 单独 Opus 资格与普通群原session实际App重开 | 三真实驱动，旧Work V1/新W2 V2、h1/h2、项目Gate/历史/真实权限失证及手动原Work续接。 |

以上仅为本次新增部分覆盖（已有关联旧I/E不重算），**不宣布任何整条PASS**。原用例文档读取哈希 M17 d07fd1aefbdc43815eecdc1854c33e292579f0020dab26dc4511215631f05e9b；M18 58240670be51940dcefb169e9ae63366dd1e6fd078ca088edf76707eabdee8be。

## 6. 释放与归档

原两个新 actual app PID28000/32721 正常 exit 0 signal null，无 renderer error；原旧故障 App 正常退出未证但已不存。DB 3 run均 stopped、6个 CLI/bridge均 exited、12实际 activity finished。独立精确只读 ps 核11个原记录PID（旧20083/42686/47719/54135/54145，新28000/32721/32036/32082/32868/32880），无一存在；仅原固定代理TCP55440无 LISTEN。普通 sandbox ps被拒的原输出保留，随后仅授权精确PID只读核验，不终止任何进程。`cleanup-original-processes.txt` 原证。目录/tmp证据有保留，不是活动资源，不删他组。未知资格子进程PID和未记录调试端口不伪称独立逐一查过。
- `audit.json` 为独立机器证据及完整安全ID/原摘要/版本/事件；`audit-readonly.py` 可重复仅只读原冻结及同DB验证，不启动 App；`audit-attempt1/2` 保存本独立脚本初版误用legacy字段、误把内层drain hash等同terminal hash的红（均审计夹具错误，已按实际生产contract恢复正确独立验证，非重跑业务）。
- `safe-evidence-whitelist.json` 是允许归档的精确文件清单与逐文件SHA，不是要求复制整个原目录。明确排除原 DB/任何 native HOME、agent state/history/tokens/provider配置/真实环境/原系统 keychain、包二进制及全部未核原日志；raw driver只给hash及scope，不归档其完整实现。本报告只含合成业务和安全元数据。
