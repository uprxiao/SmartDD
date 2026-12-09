# DEV111 · M17 真实 Codex 订阅身份绑定和原发行门前核验（2026-12-09）

遵照已确认的 M17 优先、业务场景分组策略，现行 R1.0/T2.0/A2.0 不变。基线 feature/0.1.8 / e62c1a7f1a3d3fcc32801f173ac6860bd860e055。本人已完成 [DEV109 独立官方订阅登录](../M17-M18_DEV109_20261209/README.md)。本班只在独立已授权测试账号及合成数据上执行；不使用日常 Profile，不接入新的供应商，不发送任何真实业务、正式六岗 SOUL/SOP/Skill 或账号凭据，不改变安全存储、原许可或正式 Work 历史。

## 当前原生受管目标与发行门缺陷

- [独立现行源码复核](independent/closure-source/review.md) 与 [独立接口证据及旧基线受控红](independent/scope/review.md) 区分三个层次：实际订阅目标及身份、实际原生权限/方法/角色资格、逐次 Work/Attempt 运行和权限。普通 M14 模型列表缓存、登录型 Profile 的空 models/defaultModel、native 工具名称或原生 read-only 配置都不能单独签发执行资格。原 Profile/runtime 全投影包含实际 cwd 相关项，不等稳定身份。
- 参考官方 [App Server](https://learn.chatgpt.com/docs/app-server) 与 [Permissions](https://learn.chatgpt.com/docs/permissions)，并以本机实际安装 v0.173.0 的 [协议字段安全投影](independent/scope/evidence/schema-projection.json) 为准。真实 off-turn [account/read 字段存在性](account-shape/account-shape.json)，不刷新 token：ChatGPT 登录类型、实际 userId、plan/email 字段及 routing 结构可核，不以缺失 workspaceName 或不存在的顶层 accountId 猜账号；只保留摘要和布尔结果。准确原进程正常退出0，模型回合0。
- 当前生产代码：限定已核版本、实际 CLI 真实路径和明确受管隔离投影；同一次新目录探针实际查询账号、严格完整且无歧义 model/list、再核账号，不用 display cache、默认回退或旧静态列表。准确模型/显式档位（未指定时仅用该原 offering 当前公布默认档位）与稳定账号目标及单次实际 scope 分开绑定；5分钟内的本机观察只为目标准备状态，执行前重新核验，未证、漂移、无实际原生资格继续拒绝。账号、email、路由原值不进 Work 收据。尚未将明确待证的 Codex native ACL/方法能力标为已证；现行原生专业适配仍有 Claude 专用限制。
- 生产 AgentRunService/TaskService：受管订阅绑定进入原 launch 与 compatibility；真正原生 open/resume 前核账号与准确模型/档位，实际账号发生变更使准备失效。原输入先确认本轮 native 会话和账号，再进入原 durable issue；在原准入提交内同步复核当前 owner/authority 与账号准备收据，原 dispatch/start 前再复核。撤权、停止、目标变化或预检不充分不新建原生输入、不回退其他模型。若原 durable intent 已产生才失效，保留原 issued 事实以原回执核定；不宣称已发或自动退款、补发。普通非受管 M14 路径、独立 App 的 SMARTDD_CLI_HOME 登录探测安全限制保持，未以测试夹具冒产品登录或安全授权。
- 原 native profile probe 未获终态时，变更目标/配置不能替代原未知操作；仅明确失败可依原合同另行受控重试。稳定目标观察不是任何系统权限、原生角色或方法签发。

## U / 独立受控 I 与真实 I 的证据区别

- [首批8项同旧源红](unit/red.json) 0/8，通过实际安装依赖执行而非 Corepack 私有HOME错误；[首批绿](unit/green-first.json) 76/76（包含原司机回归），[终版协议/绑定 U](unit/unit-v2.json) 14/14。独立旧基线 [协议受控观察](independent/scope/evidence/controlled-observations.json) 2/6 通过、4/6未具当前契约，非本班终版失败。
- [独立真实持久宿主/受控 native I](independent/managed-issue/v2/review.md)：实际生产 BotWork/Plan/Attempt、Admission、Budget、M14 AgentStore/RunService 及15个各自的真实文件 SQLite 全闭；其他原前置和外部司机明确受控。14个独立合同（旧13绿＋新物理根1绿，不重复计数）：正常 native prepare 之前原 turn accepted、budget reserved，无 issue，原 durable issue 后才 dispatch，唯一一次受控 native start/terminal 后原预算 settled/准入 released；两处异步窗口的账号变化/停止/撤权6例均保持原 accepted/reserved、native0；host false 及缺绑定、不匹配、能力/authority 缺项均未原生派发；已 durable issue 后失效保留原 issued、native0，不冒自动重试。旧外围 discard 断言红仍 [独立留存](independent/managed-issue/v1/evidence/test.log.txt)，新根仅修观察器并通过实际完整原正向。原候选与终版 [13项精确对比](independent/managed-issue/final-source-comparison.json) 核核心 Run/Task/Driver/Launch 未变，随后实际 Driver/Wiring 有两处独立演进，实际账号协议另证。此 I 没有供应商或真原生 ACL/资格；不当成同一个真实 Work 账务正向验收。
- 相关初次 Node 进程误用 Electron ABI 的 native SQLite，原报告 [94 passed / 322 failed / 1 skipped](regression/related-first.json) 保留；改用对应安装的 Electron 才正确执行独立相关 [416 passed / 1 skipped](regression/related-v2.json)。最终双类型检查 0/0；[终版38文件](regression/final/paths.txt) 实际 **981通过、3条件跳过、0失败（984个子测试）**，[完整报告](regression/final/result.json)。不把子测试数量当成正式业务用例。

## 真实独立 Codex 账号/目录/原生执行 I（两次精确源，保留红）

1. 在本人刚完成的独立官方订阅，本轮准确生产 resolver 运行实际官方 CLI v0.173.0，真实 login status、当前 account / catalog，同一个真实本地 AgentService login Profile；不持久化静态 offering 列表。当前实际 GPT-6.2-sol/high 可绑定，目标查找有效但 NativeProfileQualificationService 仍 unavailable，真实资格原件为空。实际身份强制不作默认回退。
2. [实际 v1 red](actual-subscription-v1/actual.json)：所在候选先真实正确目标准备成功、错误账号摘要真实拒绝前置，原负向 OS exit0、无 session / turn；实际合法 native open 过严判为账号/路由或绑定不可核（原错误 SHA 对应 exact 原代码通用拒绝文案），没有发任何模型回合。该 red 不追认，准确原源保留于 [v1 delta](source/v1-delta/)。
3. [实际 v2 green](actual-subscription-v2/actual.json)：现行源码精确核两次实际账号一致及第二次核验期间不变，第一次实际 account observation 确有初次身份通知（该现象实测，不猜 v1 原始未记录通知细节）；错误账号仍被实际 open 拒绝（account-mismatch），native session0/turn0/exit0。合法实际账号及同 peer 绑定通过 open → 准确 native 模型 GPT-6.2-sol/high、developer-instructions transport → 原发起前再核实际账号 → 单一短合成文本 marker 的真实原 turn → 同 clientInputId、nativeTurnId、原 terminal completed，实际无工具执行。供应商返回真实原回合用量 total **12,479 tokens**（input 12,463 / cached 10,368 / output 16 / reasoning 0），单次实际用量非账单或实际 Work 结算。准确正向原 PID50212 正常退出0。故意修改本次私有配置元数据，当前 lookup 与 launch assert 拒绝，随后恢复原样。
4. [真实 v1/v2 完整实际执行夹具](actual-subscription-v2/actual-fixture.test.ts) 及 [最终 v2 1/1](actual-subscription-v2/vitest.json)，[版本源核对](source/actual-worker-source-check.json) 两者各387条全同各自清单，v1 仅两差异。独立直接真实登录状态探针是该私有服务观察的真实前置，不改变、不绕过实际 App 原保护，不冒日常 App 实际登录/MD/权限。每次准确临时 config 文件归还原本不存在状态；未读取、复制、打印、散列 auth.json 内容。
5. [独立关闭审计](actual-subscription-independent-closed-audit.json) 对两物理 SQLite 库 immutable read-only query: quick_check=ok / FK0 / 无 sidecar、关闭前后 hash不变、原 Task/Agent_Task/Turn/Work/Run/Attempt/Probe/Admission/Budget/Secret/Provider 等各安全业务表全0；本轮实际隔离 state无进程 holder、临时 config 已恢复。未将两套不同证据拼接成同一条原 Work。

## 正式冻结与交付边界

[最终387项源码清单](source/DEV111-source-manifest.json) SHA a8f3f84ddeeb8f52588cf818346f73b16c9bd77eb0e2aa4863b120516d296305，16个本轮源与测试路径。原型 SHA 4fc1796dd27d4e2c45c4ecf7de4277df83e501fa2e2912f888108faa627e2fe8 不变，原需求/原型/用例合同不改。新独立 macOS arm64 包 [构建/原生 smoke6/6](build/output.txt)，[包实际哈希和编译内容对比](build/packaged-hashes.json)，[最终暂存源复核](build/packaged-hashes-staged.json) 387文件一致：asar SHA c35a5971406cb4693732f89312c58041ddb9ebf1b78f319454bcddab13d100bd，exe SHA cb86fc794875ed05b67a3ef29f79f58a6bbc45e933d083c38fbf95be6dc254bd。24个主进程/preload 仅 out/main/index.js 改变，733 renderer文件逐字节不变，native helper两哈希与DEV110一致。生产变化已重建；本班没有新真实打包 App E 或系统权限 S，不把单独原生服务当包 UI。

本班新增正式整例 **0**。整体 **61/187（32.6%）**，M17 **39/108（36.1%）**，M18 **22/79（27.8%）**。A011/A065/A076/A095 与 B006/B007 共同账户、实际目录和发行门前置有进展；A089 原手动已核，自动压缩及实际当前 MD/原 Gate 保持欠证。真实当前 scope 的宿主方法/物理 ACL、自然同轮自动压缩与原角色保续、实际同一正式 Work/Attempt 的 native 业务和实际页面及受影响回归尚需。下一组继续优先 M17 共用实际业务资格与权限，不重复已明确实证的账号/目录。需要本人操作的实际系统前置继续集中最后；未安装日常 App、提交、推送、合并或发布。
