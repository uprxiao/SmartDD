# DEV36a 独立实际冻结源码＋四岗文档链测试（测试执行者 A）

本轮只读协调者冻结源码、复制并修正**私有测试驱动**；没有修改任何公共生产、测试、结果账或暂存区。实际执行是在协调者核验旧 App/监听退出、明确移交 UI 后，使用一次全新的私有 HOME/userData/profile 和 synthetic Git 项目。真实外部调用仅用户原已授权的 Model Hub Opus 5.5/high、产品一次连接探针、一个资格原请求以及一个新 Work 内的实际模型交互；原请求未知不重发，无真实旧数据、外部项目、其他供应商、系统鼠标键盘、外发或项目命令工具。App 配置只接受公开合成 token；真实上游密钥仅外部狭窄桥进程内存，不入 App/库/日志；系统安全存储使用明确的公开合成夹具，不构成真实 Keychain 认证通过。

## 冻结与驱动（`original-driver.mjs` 保留原字节）

- 原协调者驱动 SHA-256 `0e39a7fbc5fe1768ead7c394d53ef2fab156d7e39c32a94e631eb1650fdb1c7a`。
- 私有实际驱动 `driver.mjs` SHA-256 `6ad1d7b5a5fb8254770da6b4da990a4b1c576ca0538a2e05de98b83c53c139b0`。
- `preflight.json` 完整核对 DEV36a manifest `4cb4c96e88744d5d0dcac1bd1d93a49449721832868df9a30a3904f760b5648c`，320 overlay + 19 approved assets，真实包 asar `0cb3609764a29a503f01cd12f397b3292e149c39d42af835fdc850309011d3c8`，exe `f422e3256704229295d86c1d2c9e0a573f79bedff3d07ceeee86c938eb5e0fc9`，冻结 harness 与 isolation 路径脚本精确哈希；`cdp-preflight.json` 8 literal expressions, 0 failures，动态拼接表达式运行前语法编译。无 App/供应商的 offline 预检同时验证精确输出和越界拒绝、实际生产 connectivity body、无额外 tools/model/effort。

## 审计指出的原驱动缺陷与私有修正

1. 原 `v.length===1 && v[2].state!=='running'` 在唯一原资格请求发出后必错误，改为 `v[0].request_id===requestId && v[0].state!=='running'`，保留原请求身份，终态只读观察。原 `DEV06-package-source` 改精确 `DEV36a-source` harness，限定唯一无预存数据私有物理输出根，校验全 manifest 与实际二进制；`--plan` 无 App、密钥读取、外部监听或调用。实际入口须 `--execute-once` 和明确执行许可。
2. App 环境白名单 + 独立 HOME/userData/TMPDIR；外部代理独有上游密钥且只转发指定模型、固定路径/synthetic token、已知 `beta=true` 协议、精确资格3个及生产24个 host-only 工具目录。一次固定连接探针；原资格/业务阶段有界，不由测试自动重试；完整明确4xx 与未明传输分开；初始真实发送序位、请求摘要、HTTP状态、实际响应字节摘要、完整性、SSE `message_stop`、pipeline/end/aborted 逐请求留证。未明停止后续转发；仅用实际原生产协议。
3. 后台 CDP 精确绑定本轮 PID/可执行路径/userData/HOME/renderer URL；实际控件唯一、可点击、无遮挡、400ms稳定，hover 后再次核坐标。真实用户界面工作流全部采用实际页面 Input.*，不使用原生选择器、不抢焦点、不移动副屏。非被验收配置前置由已授权可信生产 IPC 准备。记录实际输入意图及回执、正常退出；不通过直接 store/DOM 值或测试业务RPC代替 UI。
4. 具体项目授权不是 `read-intent` 或任意写权限：实际用户确认精确需求版本+摘要，候选三独立节点按明确原料→作者→不同审核；仅资料、事实复核两节点 `shared-directory/enforced-read-only` 精确 `inventory.txt`; 作者 `private-work-documents/write` 无原项目路径；实际预检显示冻结 commit 和拒未提交改动/其他路径，接受时生产原 `private-document-launch-authority` 同事务登记准确项目、物理 Git 根、commit、每节点 path/blob/digest/bytes 并重新核预检摘要。实际 `BotProjectSnapshotInputs.inputs()` 为本节点重读原 commit bytes，核原实际 grant，精确 ref `project-source:` + canonical SHA-256(commit + nodeKey/path/blob/digest/bytes)；宿主原 context receipt 逐任务/真实回合/完整原摘要和 ref 确证，不以仅文本字面符合替代读证据。
5. 本轮合成工作树原 HEAD 含 `库存差额：-3 件`，实际 dirty 同文件 `-99 件`，另同提交未准 marker。真实原 HEAD/dirty、marker、status+diff hash 在前后核对；验证原提交内容和实际资料原件而非工作树、非 raw 项目权限。实际运行内各原任务 carrier 应位于各自 `bot-private-leads` / `bot-private-attempts`，不同私有 cwd、dir_id null，M14原回合/受理/预算和释放按实际 SQLite receipts。合成合法数据有限动作，不能把潜在否定边界或用户真实系统授权判 pass。

## 判据范围

原正式 A/B 含多层合同。一次四岗合成真实运行即便交付成功，也只按本轮实际观察映射到明确 A011/A012/A013、A041/A088/A090/A095/A103/A104，B021–B024/B079 等原各步骤；不得整例统记、多算研究或代替真实不同供应商、普通项目写权限、系统 Keychain、用户主观/S 等其他未验判据。实际失败或未知保留，不能以重新发行/另建模型任务掩盖。

实际执行记录见 `actual/result.json`（运行期间增量更新）；仅将最终核验的安全证据白名单归档，禁止将 `isolated-app-data`、`isolated-home`、原 DB/WAL、native session 或任何 credential 放入公共验收账。

## 实际最终事实（原完整业务主运行，2026-12-08）

**原业务运行 5/5 observations、真实 App 正常退出0；独立复核全部事实相符。** 本次单独 Work (没有重新发行旧 unknown)：`fec4a622-1f3a-4cca-99ee-7eb15c13905f`，原 requirement `97de0614-242a-43e5-add7-c67a49a0cd8e` / confirmation `fde1dbe0-0bd2-4a4e-a9a7-c83e76db0837`；真实 candidate `5dba1b32-0ee9-4c31-b81f-70e4cbe12e21`；同原预检键 `6f2dc939-cbe4-4ac2-845a-4ef25c432629` 一次接受唯一 WorkRun `26e8e30f-01f1-4b9e-abf8-da9879fbc6b1`，最终 `delivered`，真实负责人 delivery receipt `6e466f15-6d3c-4fb4-8ae0-f9d8f54de6e3`。真实资格仅原 request `6c0e3fff-139f-4d94-bbc2-b2ec30a77716`，状态 verified，原 evidence SHA `08a60c7f8cca2943688830c5cd40ffb51b0962284508a35ec3cd510b8a7883a8`。121 个真实 HTTP request/response 全部原完整 pipeline：连接1、资格25、准备5、正式Work90；112 HTTP200+真实完整SSE message_stop，9 完整明确HTTP400（原实际SDK同逻辑交互，未由测试自动重发），0传输未知/0桥拒绝；不是121条Work、121次宿主回合或实际费用金额。真实8 M14 turns completed / 8 admissions released（全部原 drain proof）/ 8 host budget operations settled；无实际金额硬限或零费宣称。四独立 task carrier 私有真实路径、模式0700、dir_id null，三实际 child attempts completed、真实原物理文档三个V1字节及精确section literal均核，四个原确定性证据、独立 review `b6225428-1e7f-4677-b17e-6a0f3e43543e` 唯一 PASS，target version `ed3e4915-5f67-49e0-976e-4b9ba42548c0` 与 report `005bfda7-c9ce-4452-8de7-021c1f0251da`，无额外软件实现与发布。

实际项目source: commit `3bc9b7b20bd57270d5d8e5f158a6d8fd554ea056`, blob `dae6f81aaeebfe9dd02c094fbc81b484a49a871b`, 独立两节点确切22原B、SHA `7c938c5de64a17309d603d3b4c6d13bee505399d30d7ca5df0d00d16b05a7e11`。原读 receipt 资料3/事实复核7，所有精确 ref/原Task/Turn/full bytes及同物理grant核过；作者仅实际原资料输出（并分别 SKILL.md / CHECKS.md 各3次全文），负责人/作者无 project-source receipt；另所有 input-read 共117, current-read22, before-effect21, invalidated1, 未观测真实 reuse。原源 literal 同确认验收值，实际原读取与成果证据同时成立，不推断因果或任意raw ACL。实际初始 dirty/未准marker bytes、HEAD、blob、Git status/diff摘要全相符。`actual/result.json` 原证 SHA `7fcdb7932c0ef4df5335936575c630d5d630aad776de0f3492b6dc8700ebb2ac`。`final-review.json` SHA `e760304b0e82a732d8195bd3b420746b8bfa6cd07a77589853ade61378628fb3`（真实独立原物理数据库只读限定字段、原合成MD对象字节核对，不复制数据库或原生私日志）。

### 本轮后继同原物理库离线真实UI补证

原主运行正常结束后独立检查16个原 App/桥/CLI子进程 PID均不存在，原4个已登记监听端口全释放。随后仅在相同 DEV36a 实际包、同准确物理库和HOME、原Work已终结且原外部桥已关闭前提下，使用deny-only loopback（零请求）、外部代理关闭、无真实凭据、无新业务动作，真实UI只读补四页签。两个独立维护的驱动原件及失败保留。

- `ui-review/result.json` 第一轮：实机四页签恰4，计划3真实节点/依赖/项目及验证合同；成员4冻结状态、成果3版本+独立事实质量原判决、实际交付；真实头部直接「工作信息」按钮打开 Work 预算并返回。正式原B027要求「更多→工作信息」的入口差异如实列原红（协调者另修新包，本组不改生产）。B028首轮实际任务列表读到了真实3节点，但选择器错误（RowLink文本先为成员姓名再是node）未点到具体reviewer；退出后同一时刻sqlite3 CLI因关库时序错误，原driver exit1，后独立只读同原库比较11组业务rows完全不变（`ui-first-independent-after.json`），原两进程/3监听资源均不存在。
- `ui-review2/result.json` 后继仅针对正确真实node strong控件、保留前轮失败并先核同原库状态。实际点击 `inventory-review` 成功，真实任务列表三节点每项单次；真实交接、原实际独立 reviewer task、冻结实例/合同/输入、角色读取收据；`03-reviewer-handoff.png` 以及 `04-reviewer-native-timeline.png` 实际可见原M14 user/assistant/tool call及时间、原Run/Turn、真实原读取回执；断言标题顺序 handoff → actual timeline → outcome/review、无「历史尝试」，真实只读RPC核原对应 timeline 原ID。长会话下原复核收据summary确实存在但有限21秒滚轮未抵达可交互，保留红；未冒充完成展开、打开原M14独立页/返回重开。额外的计划项目范围定位滚轮超时亦留原图。第二次真实App normal quit0; 两轮均0模型请求、0deny-loopback请求、11组原业务行前后相同。最终两个后继自身PID/端口全部释放。原主业务全绿和后继额外UI缺项分账，不混计。

`formal-map.json` 按原正式23条实际层/缺项逐项映射，不把5组观察合并成为正式整条通过。A012/A013已是原基线PASS的仅补充当前实际证据；A041原硬只读/实际软件命令S仍未证。一切新实证仅原Opus配置、host-only文本授权。证据仅允许 `evidence-whitelist.json`，禁止完整App数据、database、credential/cipher、raw native logs及项目.git入账。协调者现已收到完整UI资源移交，无后续App或模型。
