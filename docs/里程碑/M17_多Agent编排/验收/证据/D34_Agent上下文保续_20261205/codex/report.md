# D34 Codex：角色原生通道、压缩与宿主续接专项

2026-12-05，真实开发前独立实验；非正式生产实现、非打包 App 验收、非其他 Driver 或所有角色自动通过。

## 环境与边界

- 本机原生 `codex-cli 0.173.0`，直接 stdio app-server，`thread/start.developerInstructions` / `thread/resume.developerInstructions`。本地实际生成的协议选录见 `protocol-summary.json`。
- 复用 D22 已登记直连 Model Hub Responses 路由（真实 HTTPS），独立 HOME/CODEX_HOME/CWD/TMPDIR/XDG，子进程不注入 HTTP(S)_PROXY，不读写日常配置；仅将已有授权环境变量作为子进程鉴权值，不落盘其值。真实目录中没有项目源码、业务数据。
- 两实际设置：`gpt-6.1-sol/high`、`gpt-6.2-sol/high`。每次核 native model/list、thread open 响应中的具体 model/provider/reasoningEffort，不能证明网关后实际物理模型版本。
- 真实 read-only sandbox、approvalPolicy=never、关闭插件/联网搜索/子 Agent、无项目写操作。本组动态工具只用编排探针自身的合成不可变读、模拟 review 收据；不连接正式宿主/Git/外部业务系统，不证明生产 ACL/事务。
- 合成 role code、合同版本和每阶段独立 case code 只在 developerInstructions 中提供；warmup 只返回 READY，后续用户输入没有重复角色/合同字串。自动压缩使用本机真实配置 `model_auto_compact_token_limit=1600` / `model_auto_compact_token_limit_scope=body_after_prefix`，read fixture 的 96 行惰性合成记录触发实际压缩，不暴力填满上下文。此为实验配置而非产品默认。
- Native rollout 私有观察仅抽取记录类型、role、完整正文 SHA256 匹配、事件序号；不归档原始会话、模型内部推理或鉴权信息。不直接抓取实际 TLS 请求体，所以证据范围是原生上下文记录+真实后续行为，而不是网关侧全链审计。

## 实际结果

| 样本 | 原生手动 / 自动压缩事实 | 角色及后续行为 | 结论 |
|---|---|---|---|
| manual61 | 真正 compact item started/completed @29/33，turn completed @35 | native replacement_history 仍有完整 role=developer 原文，SHA 与注入精确一致；初版 harness 等待旧 thread/compacted，未识别此正确事件，未进行后续 | 原生事实正向、**观察器红测 / 业务后续未执行**。原记录独立保留 |
| manual61-r1 | 新独立样本，修正等待 contextCompaction item 完成及同 turn terminal | READY 无标记；手动后同 thread 未重注入而正确 review；关闭本次进程后，thread/resume 重新供给同一冻结 developer SHA、同 thread ID，使用未在前面用户/可见回复出现的新 case code 正确 review | 该样本手动与显式 resume 正向 |
| auto61 | 同 turn read @22 → contextCompaction 完成 @30 | replacement_history 的 developer 整段 SHA 一致；模型压缩后重复 read 请求 @36 被夹具拒绝，未发生第二次读取；正确合同 submit @42、terminal completed；native 有一次 stream disconnect willRetry=true，由 native 内部结束续接，宿主探针未重发 | 原生角色持续和后续有效行为正向，但模型可能丢已完成动作进度；宿主去重必需 |
| auto62 | 同 turn read @22 → contextCompaction 完成 @29 | developer 原文 SHA 一致；模型再次 read，被拒绝后无 submit，正常 terminal 但未交付合同。可见最终答案表示读取工具返回拒绝，无法核对 counts，review 未提交 | **业务合同失败**，不是驱动无法注入/无法压缩 |
| auto62-r1 | 新独立样本，同 turn read @22 → contextCompaction 完成 @29 | 原生 developer 完整 SHA 一致；重复请求使用同一冻结逻辑 operation key，@35 仅返回第一次执行时缓存的权威短收据（逻辑键、原 native callId、源结果 SHA、counts），sourceReadExecutionCount 仍 1；@39 正确 submit accepted，@46 terminal completed，最终合同正确 | **原生角色＋宿主按原键恢复现行事实的合成原型正向**，未复用/改写 auto62 红测 |
| manual62 | 实际手动 compact terminal；同进程无再次供给角色、后续合同正确 | READY、postManual、显式 resume 同 thread+同 developer SHA+新 case 全部正确 | 该样本手动与显式 resume 正向 |

初始红测原因：本版本实际发出 `item/completed` 中 `contextCompaction` 与对应 `turn/completed`，未观察到 schema 中的旧 `thread/compacted` 通知。修正是使用实际 item 完成并核对同 native thread/turn terminal，仍支持旧通知作为候选信号；初版业务后续没有提交，不重发不明操作。修正版从新独立 fixture 开始。

各样本使用独立合成标记、独立 profile state；原始记录仍私存，各自脱敏结构凭据可见 `<label>/events.ndjson`、`<label>/rollout-structure.json`、`<label>/fixture.json` 与 `<label>/summary.json`。总核对结果见本目录 `summary.json`。

## 请求/资源

实际执行边界为两个模型的各一手动+显式恢复样本、各一 auto 样本，以及一个 recorder 修订的新独立手动样本、一个幂等恢复新样本。各操作有限次、各轮有界超时（warmup≤90s、manual compact 120s + terminal 40s、postManual≤100s、explicit resume≤110s、auto≤170s）、自动样本限制观察到的 native compact 和累计 token（紧急停止，不循环发起新请求）。探针自身不自动重试结果未知。样本持续约 28.5–128.0 秒；原生最后累计总 token 约 22,192（初版 manual）至 64,323（auto62-r1），含 cached input，resume 可能延续同 thread 累计值，**不能加总作精确计费**；本组不承诺费用或 token 统计等同于实际服务账单。实际 cumulative counter 和 native error 见总账。

所有本组已启动 Popen 进程均通过原句柄关闭，原进程组在最终立即存在性检查中均不存在；没有清理/停止其它运行。原始私有运行目录不归档。

## 建议合同

1. Codex 首选 native-persistent role channel。验证实际本机 driver/version/profile，冻结 role/current contract digest，关联 native thread/turn 和 generation；此次证实 native contextCompaction replacement history 的 role=developer **完整原文**保续。手动+后续和显式同线程 resume 样本均正向。
2. 不要将原生 developer 保留等价于模型绝不忘记工作过程。两个初始 auto 都实际再次请求读；6.2 在拒绝重复但未提供旧事实时正常结束却未完成交付。宿主的当前 task state、真实已完成/未知 receipts、业务幂等键仍独立权威；允许受控恢复同一原键的已完成事实，不重执行源动作，不仅靠提示语说“别重复”。
3. 生产须对真实工具/副作用做精确准入与幂等：本样本稳定 logical key 由合成规则显式提供，实际 host 应从冻结授权、确定任务/操作身份和事实记录派生并核对；不能信模型凭空输出的 key/状态。未知结果保留核实，不当作完成来重放。
4. 对真实运行时先验证渠道和有效上下文 at the safe boundary，不必每轮让模型背角色；原生持久 role 与动态 task state 可靠再取是两个层次。显式同线程 resume 本次重新供给同 digest，**未验证裸 resume 不传 developerInstructions**。当前生产接线/强权限/所有档位、普通任务回归等正式判据均另验，不宣布 M17 正式 PASS。

复核：`python3 verify_evidence.py --out replay-summary.json` 从已脱敏数据重算判据；不要在历史材料复核时使用 `--live-check`（它只适用于本次立即检查）。重跑真实样本为独立经授权调用，不属于离线复核。
