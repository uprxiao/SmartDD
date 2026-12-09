# DEV112 · M17 真实订阅宿主专用目录与原发行前目录复核（2026-12-09）

继续 M17 优先，承接 [DEV111 真实订阅目标与原发行门](../M17-M18_DEV111_20261209/README.md)；现行 R1.0/T2.0/A2.0、feature/0.1.8 / e62c1a7f1a3d3fcc32801f173ac6860bd860e055 保持。本人已完成的独立官方订阅，用于本次纯目录验证。所有四轮真实 Native 进程都没有发模型回合、没有执行任意工具、未连接日常 App，不发送真实业务、正式 SOUL/SOP/Skill 或凭据。仅本轮独立新建的完全惰性合成 stdio MCP，可 initialize/list、任何实际 tools/call 一律拒绝；不是实际 Work、真实方法或模型工具消费。

## 实际红 → 产品修复 → 真实新根复验

| 轮次 | 真实观察与原结果 |
| --- | --- |
| [v1 原包源 FAIL](actual-v1/actual.json) | DEV111 冻结实际 resolver 与绑定账号成功；原完整目录出现目标本机合成2项之外另一账号级远程 server（工具数量256、资源数量108、认证模式元数据，仅观察数量和来源形态，不保留实际名称、资料、原账号值或凭据）。现行完整目录拒绝其他/重复 server 的原门正确停止，原错误摘要对应此固定拒绝；实际模型0/工具0。不是产品安全授权已通过。 |
| [v2 连接器修正后 FAIL](actual-v2/actual.json) | 独立源码对当前治理投影/严格订阅 probe/受管 driver 启动加官方连接器控制 `features.apps=false`。真实完整目录只剩唯一合成本机 server、2工具、无其它资源，实际 schema 与本机合成源一致；原驱动在原目录观察时曾接到状态变化正确保守拒绝（实际错误摘要对应原 revision 检查；该轮未采集具体通知，不能臆断原事件细节）。原 PID81532 exit0、工具0/模型0。 |
| [v3 最终生产驱动正向，外围观察器 FAIL](actual-v3/actual.json) | 初次目标本机 server 实际 `starting` → `ready`、无错误/失败原因、准确线程内本机注册。首次观察失效不使用旧 connected 页，在原有启动时限内真实重取完整目录；两完整目录页均唯一合成本机2工具、无资源，并出现真实 host ready 及同线程准确原摘要。外围测试误把生产内层「规范化 schema 字符串」以数组参与外层摘要，致正式准备前断言失败；[独立不调用模型的摘要结构核对](actual-v3/digest-projection-check.json) 用原实际合成 source 重算两种摘要，分别精确等于原观察器和真实生产目录，证实此红是检查器格式，不追认原未做发行前核对。 |
| [v4 同最终源真实 PASS](actual-v4/actual.json) | 仅新独立测试观察器摘要结构修正，生产387路径同 v3。真实账号/准确 GPT-6.2-sol/high open，原生 starting、ready 与真实全量三次目录观察（每次唯一合成本机 server、2工具、无其它 server/resource、实际 schema 与合成源摘要相同）；生产 host/managed-codex-mcp-catalog open 及 before-turn 同准确 native thread、同摘要、明确 qualification:not-established。真正 `prepareManagedSubscriptionTurn` 发行前实际账号和目录同 peer 核验通过，原准备可验证、随后主动 discard，原收据不可再使用，不调用 startTurn。原 native PID24855 exit0；所有四个本机惰性桥进程实际握手/目录 list，无任何 tools/call，另已验全退出。 |

官方 [Codex managed configuration](https://learn.chatgpt.com/docs/enterprise/managed-configuration#configure-network-access-requirements) 将 app/connector 集成与 MCP、插件、命令网络控制区分；本修复只在原 governed/profile 及真正受管进程临时关闭该额外能力面，普通 M14/standalone 无此改动、不写用户 config、不改钥匙串或实际 OS 安全策略。严格完整未过滤目录验证、未知/外部 server 严格拒绝继续执行，不凭配置设置来推断业务权限。

实际 v0.173.0 本机生成的 [startup 通知字段投影](source/startup-status-schema-projection.json) 与实际 v3/v4 通知相符。修复只允许 **尚未确认会话、准确期望本机 server、无错误/失败原因的初始 starting** 触发原完整观察丢弃及有界重新取证；完全连接、精确 schema、无其他目录仍必需，失败、取消、其它注册、未知或已确认后原待发检查中的状态变化必须拒绝。原严格 before-issue 准备收据仍随 revision/账号/停止失效。已知未发行失败后显式新输入，仍只允许独立重新完整目录检查，宿主实际资格与原请求/权限另核，原未知操作绝不换键自动重发。

## U、相关 I 回归与新包

- [初次两项旧生产红](unit/red.json)：缺额外账号 connector 隔离2/2 fail；[修正后相关117/117](unit/green.json)。初始状态新候选 [旧红](unit/startup-red.json) 中两项拟新增约束失败、5个硬拒绝对照绿；候选曾将确认后任何已明确未发行故障都永久禁止另行核证，[原既有合法显式新请求回归红](unit/startup-green.json) 保留。这超出了本轮修复，收回扩大语义，只让初始准确 starting 重新取完整目录，失败/取消/未知/外注册严格拒绝；新对照检查已确认后的原待发观察发生 restart 时必须拒绝、不复用旧页。现行 [124/124相关 U](unit/startup-final.json)，未改变原合同或原既有测试期望。
- 最终 node/web 类型检查0/0；[中间 v2 38文件 983通过/3条件跳过](regression/final-regression/result.json)；最终原并行构建/系统 I/Git 自测 [993项首轮 989通过、1失败、3条件跳过](regression/final-v3/result.json)。原失败为未变更的 actual unfinished Git cherry-pick 测试，报告只带 STACK_TRACE_ERROR、用时5303.57ms（v2 正常1838.63ms），不能由该报告认定业务逻辑缺陷或100%确定超时；按不并行打包/真实进程的原条件另作完整38文件复验，保持原测试时限与合同。 [终版无并行打包的完整复验](regression/final-v3-quiet/result.json) **990通过、3条件跳过、0失败（993个子测试）**，原同一 cherry-pick 用例2243.70ms通过，生产源、用例与超时未修改；原并行结果保留，资源竞争为可解释线索而非确认的产品缺陷。
- 最终[源清单387](source/DEV112-source-manifest.json) SHA 52c1c4af7dcf07963a68643bd23f730924522bed71be9d10e2f7b48d776b91f5，本轮5源码/测试文件，v2仅两实际驱动/测试与最终差异，v1原 DEV111 冻结可查；[四实际源精确一致性](source/actual-source-check.json)。共享原型未变，需求/原型及187条原合同不改。
- [正式私有 macOS arm64 包](build/packaged-hashes.json) asar SHA f7169c2564c1d983475ca3c762b91bdd8d393a34fad538bd6489a68e012725a4、exe SHA db1bc7246c4677e6612237bc658adfb8f46970564f41eb3ff1030b9d8e8d6670，24个 main/preload仅主入口变化、733个 renderer 与 DEV111逐字节不变、原 native helper 哈希保持、构建及6项 native smoke通过；[源与暂存精确复核](build/packaged-hashes-staged.json) 387全同。非新的真实 UI E/S，不安装或启动日常 App。

## 隔离与接续

[原 v1](actual-v1/independent-closed-audit.json)、[v2](actual-v2/independent-closed-audit.json)、[v3](actual-v3/independent-closed-audit.json)、[v4](actual-v4/independent-closed-audit.json) 独立 immutable read-only 物理审计：4个独立 SQLite 均关闭、quick_check=ok / FK0/无 sidecar、11类安全/真实业务（Task/AgentTask/Turn/Work/Attempt/Admission/Budget/Probe/Secrets/Provider 等）行全0；各次所记录准确的 bridge PID 及已记录 native PID 全已退出、测试状态根 holder0、私人临时文件配置恢复为原不存在状态，未读、复制、打印或散列 auth.json 内容。各次错误保留、不重发原未知。

**另一个实质前置：** 真实完整目录的一个逻辑本机 server，在实际 native open/多次列表中可产生多个实际桥进程（四轮分别观察2/2/3/4，v4四个握手/目录 list）。这一事实不能证明正式产品一票据/准确桥 PID 有效，更不是系统读路径 ACL、真实业务工具响应、当前 MD/原生自然压缩及角色资格。下一组先核物理主进程、桥进程用途/票据、真实宿主工具调用及隔离合同，权限不可核保持拒绝；禁止把多个临时目录进程当作同一真实业务授权、放宽现有守卫或试验代正式 Work。当前原 NativeProfileQualificationService 仍 unavailable，实际独立登录 guard 保持。

本班新增正式整例 **0**。当前整体 **61/187（32.6%）**，M17 **39/108（36.1%）**，M18 **22/79（27.8%）**。新增的是实际目标/目录及发行前准备的原生子环节，关联 A011/A089/A095/B006，仍未全部约定 I/E/S。先按 M17 正式业务前置继续，尚不需要本人再次登录；不提交、推送、合并或发布。
