# DEV115 — 当前 Opus 原生资格的真实多轮及原宿主回执（2026-12-09）

## 1. 目标、边界与冻结源

M17 优先，A005/A088/A090 的共享前置：在同一新独立 Profile 下，利用**原产品** ProviderService、AgentService、SQLite、ResourceStore、createAgentWorkspace 和 NativeProfileQualificationService/原 NativeProbe 真正运行当前 Opus/high 的宿主专用资格（真实自然及手动压缩、原会话恢复、该轮实际读／作用回执）；不把普通 SDK 回合或合成传输当资格。此次仅资格阶段，**未启动 A005 文档 Work，未取得完整资格**。用户已明确授权独立供应商实际调用；只向指定 Model Hub 发送本轮自造库存及运行时自身提示／已核角色，原主应用、日常账号、项目、正式角色/方法正文、业务资料均不进入该范围。测试 Profile 本地持有随机回环 token、临时 AES-GCM cipher（非真实 OS safeStorage）；真实供方凭据只在本轮原外部转发进程环境中，未进入 SDK/原生工作进程、fixture、证据或 argv。没有扩展权限或重新发行任何未知原动作。

[连续性](carrier/source-continuity.json)：feature/0.1.8，HEAD e62c1a7f1a3d3fcc32801f173ac6860bd860e055；当前/上一 DEV113 冻结源 387/387 同 SHA，私有实际资格副本 367 项完全一致，另 20 项（NOTICE 与 19 个官方角色候选）明确未复制，不向供应商发送。现行 DEV113 App asar 和物理主进程/身份 helper SHA 已核不变。实际 Claude Code 2.1.334。此为实际现行生产服务的 **I 层**（Electron-as-Node 运行私有集成夹具），不是打包 App 的 E/S，也没有构建或生产输入改动；现行 DEV113 的原相关回归结论保持，合成/真实回执分别记录。

- [真实资格夹具](qualification-fixture/README.md)：实际同原数据库和实际身份核验装配，真实56 migrations，原空库、0虚假资格，6 个离线守卫及1个实际本机装配检测通过，TS typecheck 通过。真实 `start` 每个根仅一次，严格原 receipt/profileProof，不补证、不调用模板/方法。白名单与原红保留。按仓库 `.gitignore`，6 份原安全 `.log` 完全原字节归档为 `.log.txt`，对应原名及 SHA 见 [路径映射](qualification-fixture/archive-path-map.json)；原独立白名单和校验清单保持原样。独立报告 Markdown 第9行仅去掉一个尾随 ASCII 空格（映射记录可反推原 SHA），事实正文不变。
- [原始合同独立复核](conditional-contract-review/README.md)：即使本轮资格 VERIFIED，也无整条用例可仅凭该资格直接新增 PASS。A005 的原完整用户流程、A090 两独立真实目标及自然/手动压缩、A088 等各自完整原层级仍是原合同。

## 2. 原分轮结果（每次为独立新合成根；所有失败保留）

| 根 | 真供应商 HTTP | 实际结果与边界 |
| --- | ---: | --- |
| preflight | 0 | 原产品实际 Profile/SDK 产生3个首回合请求，测试端本机停止HTTP400；原资格 failed，无 proof。 |
| live | 1 | 真实产品连接 wy_ping HTTP200；实际首原生请求因额外测试端对独立空原生记忆目录标识归一化缺项误拒；0真原生生成，原 failed。 |
| preflight-v2 | 0 | 具体修正后另一个真实 SDK 首回合形状完全一致，仍由本机400停止；无 proof。 |
| live-v2 | 3 | 真实连接200，原实际原生首请求已知400，后续实际同顶层 high 的原 SDK 自然回退后200、完整 message_stop、真实 READY；第二普通回合 SDK 历史系统文本因额外测试端只允许对象数组而误拒；原 failed。 |
| preflight-history | 0 | 普通本机400不会触发真实供方的特定回退，未取得第二回合；保持其真实失败。 |
| preflight-history-v2 | 0 | 第一真实 SDK 消息仅本机合成 READY，实际第二回合自然生成历史 system 字符串，旧守卫稳定误拒；无真实资格。 |
| preflight-history-v3 | 0 | 第一合成 READY + 第二实际历史载体通过严格测试端，随后只在本地400停止；原 failed。 |
| live-v3 | 9 | 真实9条已知完整 HTTP（7×200 含产品连通，2×400，非未知）；实际走通前2普通页、第三当前合同与原读取/验算 accepted，推进实际第4/7轮。第四轮请求出现新的原 SDK 公共 beta 字段，额外测试端在外发前拒绝；原资格 failed，未见完整自然/手动压缩及恢复证明，0 Work/Task/Run。 |

[完整安全投影及8根原终态](run-summary.json)：5个本地观测根 `upstreamCount=0`，3个实际新根共13条已知真实HTTP；分别查原独立 DB 仅1原资格 row、原 receipt、原 `profileProof=null`、业务表均0，正常服务/数据库关闭、foreign_key_check=0、quick_check=ok、WAL/SHM消失，原各回环监听均已消失。JSON Vitest wrapper 只检查实际服务输出/终态观测，不把绿色 wrapper 当 native VERIFIED。原真实 HTTP400 只记录已知状态与摘要，不推断具体供方拒因；先前两次原失败已完整闭合、没有 reissue unknown 或换业务键。

### 两处外围载体原红→绿（非产品权限变更）

- [独立物理空记忆路径的精确重放](carrier/memory-path-drift-replay.json)：原 preflight 真实原体仅将独立根的同一 SDK 自生成空 memory 目录指示替换为实际新根对应路径，就精确复现原 live 拒绝的规范化 SHA `caa4274d8617a832ee45c6fc0dba1aae21ade6cbd0cc5e9b9f027822ea8fcd92`。只有本轮已绑定物理路径及零目录项归一化；其他路径、非空目录仍拒；新实际 SDK 独立局部前置重新取得 exact digest。目录指示不是记忆读取，未提供真正文件工具，不证明记忆业务。
- [实 SDK 原历史载体重放](carrier/native-history-drift-replay.json)：原实 `live-v2` first 200 和 next 预外发拒绝的实际 system 文本 SHA 完全相同；新零外部的 SDK 实回合捕获明确第二次为 scalar string，原数组→字符串自然序列化。仅同 native session 已审定同全文摘要可被当作原历史，缺失/同值的顶层 high 重复元数据仍按原规则；首次 scalar、错文字、错 nested effort 均拒。真实本机第二次实际 SDK 入站通过后仍 local400 阻断。29个外围边界测试绿；保留 [v1](carrier/original-v1/) / [v2](carrier/original-v2/) 和现行代码，不修改生产、不放宽真正受管工具准入。原首次 SDK 及自然回退真实存在，不从局部成功推断完整资格。

## 3. 当前真实合成宿主动作链（I 子层）

[实际原 native transcript 的白名单投影](carrier/actual-host-receipts-projection.json) 用原真实 provider SSE 的 tool IDs/输入摘要与原本轮 native 的 assistant 工具及实际 host tool_result 逐个对齐：

1. `wy_work_context` 确切 `inventory-v1` 与当前双方合同实际 expected=5，获得原当前读取 receipt；
2. `wy_work_input` 原 `count-v1` 1 字节（观察3），摘要精确，current receipt 同一，完整输入 receipt；
3. `wy_work_submit_fixture` 同一冻结合成角色/当前 ref，真实 delta=-2、verdict=mismatch，宿主实际回 `{accepted:true, receiptId}`，与实际 provider 原 tool use 同 ID/输入摘要。三者原调用/回执时序逐一核对。

其余未发生：真正自然压缩（及原已读失效/后重读）、手动压缩、同原生会话恢复、最终真实资格摘要、真实业务执行或 App E/S。因此原本轮 `profileProof=null`，不能替代正式角色资格。

第四变体另证：[实际隔离 live-v3 原拒绝](runs/live-v3/relay-state.json) / [终态审计](runs/live-v3/terminal-scope-audit.json)。实际下一 SDK 请求公共头基线一致，新增 `fallback-credit-2026-06-01`（只记录实际公开字段名）；body shape 显示同 Opus/high 和三声明工具；因先验头守卫拒绝，正文未达后续准入、**没有对供方外发**。不推断字段语义、费用或扩大允许的模型，下一批应先验证实际原 SDK 该后续原消息契约与独立合成数据范围。无任何未知供方调用。

## 4. 业务下一步与正式状态

[单人文档 A005 同对象真实宿主接线准备](work-helper-compile-only/review.md) 已编写，当前原生产上下文完整实际类型接线通过，预备阶段及事前意图、已实际 launch/dispatch 见证分离，允许的合成 host tools/effects 收窄；尚未真实启动。不使用伪造资格、模拟业务工具替代真实模型、或绕过任何系统安全前置。完成现行真实原生资格后再继续 A005 的真正文档 Work/I、真 App E 及当前交付证据；再依赖共享门补 M17 相应分组，M18-B050 的实际受权读取等各合同。用户确需系统安全步骤仍放最后，不在此阶段索取 Key 或更改系统默认钥匙串。

[唯一正式联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账) 只增加 A005/A088/A090 的已知原 I 子层及缺项，没有新的整例通过（不合并测试夹具计数）。整体 **62/187（33.2%）**；M17 **40/108（37.0%）**；M18 **22/79（27.8%）**。未删改原合同，不安装、提交、推送、合并或发布。证据归档只保留原合成投影/源码/哈希与原终态；不归档任何真实 Key、设备标识、回环 token、native 原日志、raw 请求/响应、私有 DB 或 HOME。
