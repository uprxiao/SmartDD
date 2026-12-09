# DEV30 / DEV30a：真实供应商原生保续与当前宿主读取门（2026-12-08）

**结论：** Opus 5.5 / high 在本次隔离测试 Profile、真实 Claude Code 2.1.334 + SDK 0.3.321、当前 WillYou driver 中，实际手动压缩、自然同轮自动压缩、正确静态角色、当前合同/资料读取、合成结果的真实宿主受理及原 native session 恢复已形成正向专项证据。真实失败已保留并修复；不将合成资格来源、合成专业任务、私有 MCP 或本机 wrapper 当成最终打包产品 Work 资格。Gemini Neon 当前供应商主生成未得到有效终态。正式 187 条的完整状态只见[联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)，不提升未达到全部约定层级的整例。

## 1. 当前授权与范围

- 用户明确授权独立测试 Profile、沿用已批准的供应商，不使用日常 App 或真实业务数据；同日明确本轮未设硬费用上限，并说明希望 GPT / DeepSeek 使用订阅，Gemini 4 / Opus 5.5 使用 Model Hub。本轮实际发往 Model Hub 的仅 Opus 5.5 与 Gemini Neon 原配置路线（AGY 原生还产生一条辅助标题模型请求）。测试数据全部为独立合成库存表/计数/角色，不触及真实项目或账号配置，不执行真实外部操作。
- 原 GPT 订阅在**本轮新建独立** CODEX_HOME/HOME 用实际 `codex login status` 得出 [Not logged in](DEV30-real-provider/codex-independent-login-status.txt)，未读取/复制日常认证，不换 Model Hub GPT 或按量接口。旧 DeepSeek 实验路径为 `api.deepseek.com/anthropic`，独立测试凭据的订阅账单类型未能确认，未擅自发生成。两项以后按实际可用性、本人登录及账单来源补验。
- 所有供应商试验有界。私有 relay 不保留原网络报文/凭据，不跟随重定向，不改模型或档位，不以 HTTP 200、原生辅助请求、未知回执或自身声明冒充专业成功；已知失败的新独立样本复验与原失败分开。

## 2. 实际失败 → 修复 → 真实复验

| 实际问题 | 验证与处理 |
| --- | --- |
| 原 Claude 受管 native 工具没有完全收缩 | [原真实请求](DEV30-real-provider/claude-observation.json) 中，在隔离样例虽配置常见 Read/Write/Bash 等拒绝，native 仍公开 Cron、Workflow、EnterWorktree 等普通工具；原手动压缩后新请求 400。新增受管模式 `dontAsk`、`tools: []`、静态 preset snapshot、严格 MCP、空 settingSources/插件/skills；只允许当前宿主桥，原生目录/绑定/档位及工具实际不符则拒；原完整权限、普通 CLI、外部投射、运行中扩大权限及 elicitation 被拒。没有改普通 M14。见 [原 U 红](DEV30-claude-red.txt)、[桥原红](DEV30-claude-bridge-red.txt)、[实际 SDK 原生请求目录](DEV30-live-claude-relay2/observation.json)。 |
| 供应商拒绝空 tools | [无工具独立补验](DEV30-live-claude-retest/observation.json) 的实际 /v1/messages 400：工具数组必须非空。不是恢复权限；后续由实际 native MCP 提供三个合法合成宿主工具。实际初始化目录与请求均只出现这三个，未再出现普通本机工具。 |
| 原生压缩后 Model Hub 400 | [原桥真实样例](DEV30-live-claude-mcp/observation.json) 原生手动压缩已完成，但后续请求失败。第一次仅识别二字段空 system 的修复，在[实际新样例](DEV30-live-claude-relay/observation.json) 中真实工作与三条宿主回执已成功，但真正压缩后请求仍 400；原生空消息有 `role/content/output_config` 三字段。最终兼容只在受管已配 API transport 中删除内容为零且完全相同的顶层 output_config 已保留的空 system 标记，未知/不一致元数据、全部非空 system/user/assistant/tool/think 及实际 model/effort/角色不改。不修改 native 会话历史。真实复验见下。 |
| 同轮压缩通知未接当前动作读状态 | 当前 driver 提交公共 `managed-context-discontinuity` 原生实际 session/turn/事件键；公共宿主仅接受该实际 capability 已证明 notification 的活动原绑定。同步失效 exact 读状态，原键防重复、确已结束回合的迟到通知不误改当前，身份冲突停止原运行；不合成 epoch，不触发 compact。实际语义及通知 U/I 在最终回归，原生自动真实验证另见 §3。 |
| Gemini 实际主模型没有可用返回 | [真实 AGY lane](DEV30-real-provider/agy-observation.json)：实际 1.5.24 / Neon medium，主请求角色 system 及 MEDIUM 核对，原生标题辅助模型单列；主链重复实际 HTTP 200 但 native 日志为无有效 text/tool，原回合超时 unknown（未再发行同原任务）。独立新诊断 Python 无 HTTP 回执，[Node 单次新合成诊断](DEV30-real-provider/gemini-route-diagnosis-node.json) 收到 HTTP 400 INTERNAL。未拿 HTTP 200 或选档当原生生成成功、不静默换模型。产品 ACP 受管限制 ask，禁止普通 raw approval/权限扩大及外部投射；不宣称据此有实际硬 ACL 或完整自动压缩。 |

## 3. Opus 真实正向专项

### 手动、当前交接、原 native 恢复

[最终实测原件](DEV30-live-claude-relay2/observation.json)、[执行输出](DEV30-live-claude-relay2/output.txt)、[私有驱动](DEV30-live-claude-relay2/managed-provider-live-relay2.test.ts)、[本机合成宿主桥](DEV30-live-claude-relay2/fixture-host-mcp.py)。

- 实际 Claude Code/SDK 原生请求模型 `claude-opus-5-5`、`high`；原角色在真实 system，实际三种 host-only MCP 工具；手动命令原生执行，真实 compact_boundary trigger=manual。当前版本 v1 原始读入 / 实际提交差值 -2，手动压缩后 v2 合同及新资料真实读取 / 提交差值 0，原同 native session 关闭、重开后 v3 实际当前读取 / 提交差值 +1。
- 9 条实际 SQLite `ManagedContextController` 回执，三次合法提交；原生同 ID `39a2f989-06b6-4752-9ec3-0cf85617899f`，前后原生进程 code=0。实际兼容 relay 压缩后去除空、档位重复标记 6 次、原会话恢复 5 次，非空原业务保持；4 条实际上游 400（含原生自身重试）仍保留，最终每个正向任务真实完成，不声称全部网络请求无错误。

### 正常阈值的原生自主自动压缩 + 同轮作用门

[自动原件](DEV30-live-claude-auto/observation.json)、[一次真实运行](DEV30-live-claude-auto/output.txt)、[驱动](DEV30-live-claude-auto/managed-provider-live-auto.test.ts)。

- 原 native 实际上下文窗口为 400000 tokens；四页独立什么都不执行的合成库存文字，每页 220158 字节，实发送的普通 native 用户轮次，不改变原生阈值、窗口、不安排任何手动 compact，未用 host 触发压缩。前三页原实际本机用量 118658、232971、348033。第四页实际原生同 active turn 报 compact_boundary trigger=auto，pre_tokens 403180，post_tokens 56826；原生回合后实际用量 121861。
- 第四页实际通知键、native session/turn 全部匹配，主动缺少本轮新读的作用门检查实际拒绝；**压缩事件之后同一原生回合**真实调用 `wy_work_context`、`wy_work_input`、`wy_work_submit_fixture`，受理准确新合同/数值。前一 review 原件及本轮唯一提交保留，共六条实际 SQLite 回执、两份不同合成合同受理；原进程正常结束。请求中真实 system 角色与 high/目标模型保留，工具仍只有三个。
- 这两组的真实 driver、请求、事件、上下文和宿主读/作用门是生产代码层的专项实证。**明确限制：** 原生测试 root 有实验专用 OS 写入/读取保护 wrapper；MCP 桥及资格来源为明确的 synthetic fixture（以真实生产 `ManagedContextController` 保存 SQLite 收据），不是用户项目实际授权、生产 BotHostTools、实际官方角色全链、生产 QualifiedNativeRuntime 或硬 ACL 全证明。不得导入这些 fixture capability 值作为产品真实权限。正式 A090 还需 Flash 最终 Profile、真实专业输出及最终 App 接线；其他三驱动/配置各自验证。

## 4. 冻结、构建、实际 App 及统计

- 最终可恢复源码 [DEV30a 清单](DEV30a-source-manifest.json)、[覆盖档](DEV30a-source-overlay.tar.gz)，320 项源/已批准输入核对一致。较早 [DEV30](DEV30-source-manifest.json) 及 [初次构建红](DEV30-build/output.txt)、[node 类型红](DEV30-final-types/node.txt) 保留：初次 build 使用错误系统 Python、测试代码空返回类型未缩窄；改用明确支持 tarfile filter 的固定 Python 3.11，最终测试类型缩窄，生产实现未变。
- [最终 7 文件真实本机定向回归](DEV30a-frozen-verification/vitest.json) 146/146、无跳过，其中实际 AGY 回环为本机真实二进制与合成提供者，不是实际 Model Hub 正向；[node](DEV30a-types/node.exit)、[web](DEV30a-types/web.exit) 类型检查均 0。
- [最终打包后验](DEV30a-postbuild.json) 与 [App/原生哈希](packaged-binaries-sha256.json)，macOS arm64，asar `76593bdf060f3fefce0f4a8cc72619eb2d2c6e8899aaf40118859786057cfcf3`，6 个 native smoke 全部 passed。实际新包 [四段真实 App](DEV30a-final-fresh/result.json) 在隔离 HOME/userData，通过新装、正常重启、单个当前完整方法损坏、原字节恢复并重启；四原 PID 均正常退出，无 renderer error。截图：[六岗](DEV30a-final-fresh/official-bots.png)、[团队](DEV30a-final-fresh/official-team.png)、[方法](DEV30a-final-fresh/official-methods.png)、[损坏](DEV30a-final-fresh/method-damage.png)。不装入日常 App、未发布；本受影响 App 回归不是实际合格 Bot 正向。
- [实际隔离进程核对](DEV30a-process-cleanup.json)：全部实验已收到原生退出，原失败的 Claude 退出码1独立保留；12 个原模型/App PID 只读检查均不在运行。没有结束其他实例。
- [实际调用及供应商返回用量汇总](DEV30-provider-summary.json)：Opus 61 个观察到 HTTP 回执的实际 POST（37 个 200、24 个 400，含 native 内部重试），所有成功响应所报告的未缓存 input 11013、cache creation input 518977、cache read input 2291977、output 15814；按每个已结束请求的累积 usage 字段取最大再合计。初次 AGY 9 个已收到 HTTP 200（含 1 个辅助标题；主模型无完整可核用量）、1 个未知；另独立 Node 400 与 Python 无 HTTP 回执。该汇总不是账单、价格承诺或硬额度，无可核用量不记零。

当前真正生产 Native 权威仍未安装，下阶段继续连接真实权威的 profile、权限/资源、方法、真实专业接力及正式 App S/E；GPT 本人登录或 DeepSeek 订阅路线核验留待必要时集中。未通过其余原合同仍部分/阻塞，未改变 PRD/原型、正式验收层级及 187 条分母。

[白名单证据 manifest](manifest.json)：仅脱敏原件、明确测试源、日志/截图、源覆盖档和哈希。无真实用户资料、私有 HOME、会话 DB 原件、凭据或完整原网络报文；归档时按环境凭据值检查未出现。
