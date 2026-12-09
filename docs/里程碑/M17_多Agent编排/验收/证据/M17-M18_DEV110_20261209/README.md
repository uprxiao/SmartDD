# DEV110 · 真实订阅目录、显式配置目标与 Codex 原生手动压缩（2026-12-09）

继续按 M17 优先和业务场景分组，执行现行 R1.0/T2.0/A2.0，基线仍为 feature/0.1.8、HEAD e62c1a7f1a3d3fcc32801f173ac6860bd860e055。用户本人已完成 [DEV109 独立 Codex 官方订阅登录](../M17-M18_DEV109_20261209/README.md)。本批不改真实安全准入、需求范围、原合同、日常 App、钥匙串或已有正式 Work。

## 真实订阅配置共同前置和产品缺陷

- [独立目录接入评审](independent/catalog-source-review.md) 与 [实际隔离账号边界复核](independent/scoped-account-review.md)：正常 M14 已有原生目录查询；登录型 Codex/Claude Profile 的持久配置不保存 offering 列表，不能借用普通会话默认值或猜模型。原 Bot 编辑器绑定 Profile 时将显式目标自动换成默认或空值，且只有静态列表／手输，无法正确查询订阅 offering。实际 App 的 `SMARTDD_CLI_HOME` 启用时原登录状态探测依旧禁用；本班不放宽该守卫、不伪造登录／受管资格或复制凭据。
- 复用 `modelCatalogQuery`、同一真实 standalone modelCatalog RPC 和原缓存失效前缀；Bot 侧按当前 Profile/供应商/Agent 身份分离目录缓存，loading/refreshing/旧 fallback/歧义/不可用目录不允许作为当前可用项；provider 静态模型核实际协议/连接配置/可用性（Antigravity 仍使用原生目录）。明确搜索、选择模型和对应推理档位，Profile/model 切换保留原显式值，缺模型或缺档位可见且不静默改；手输未核目标只保存、不授予执行资格。历史不重新查询或改写目录。
- 产品回归 [同最终8项原 DEV108 红](unit/red-final.json) 1通过、7失败，[现行绿](unit/green-v2.json) 8/8；初次8项之前的小范围红/绿、检查了过早断言等待状态的测试缺陷和 TS tuple 修正，均留原件。新冻结 [相关36文件](regression/paths.txt) 实际966通过、3条件跳过、0失败（969个子测试），[完整报告](regression/result.json)；node/web typecheck 0/0。不是新增966条正式用例。
- [实际独立账号 I](actual-catalog-I/actual.json)：用户已经授权的独立官方订阅 v0.173.0，真实 AgentToolService（仅此私有 worker 的准确官方 Codex login status 探测）→生产 AgentService 保存真实 login Profile→生产 workspace standalone modelCatalog 无生成请求，8 项当前目录，确认 GPT-6.2-sol/high 与 GPT-6.1-sol/high（两者实际公布 low/medium/high/xhigh/max/ultra）；实际账号范围摘要绑定，不返回原账号信息。生产 Bot 配置服务同一个本地自定义模板 V1/V2 分别保存两个真实型号与 high，原版不变。当前 `model-unverified` 原生待证保持，不冒产品 App 本人的账号加载、真实受管资格、实际原型或 Work。测试中的直接官方探针不改变产品 main 或守卫，[实际执行脚本](actual-catalog-I/actual-executed-fixture.ts)、[实际Vitest 1/1](actual-catalog-I/vitest.json)、[关闭后独立物理库检查](actual-catalog-I/independent-closed-audit.json) 证明无 provider/secret、Work/Task/Turn/Attempt/Probe/预算等行，0生成调用。执行时 esbuild 仅警告描述性 scope 字段重复，实际运行成功；两次私有 type-only 预检修正字段/类型（后版无误仅做类型、不再次调用），两版本边界明确。账户临时 `config.toml` 仅确切新建 file-store 配置，结束按原文件身份恢复为不存在，未读取／复制 auth 内容；无其他窗口或账号。

## M17-A089 · 两个批准订阅模型的实际原生手动压缩 I

[实际冻结生产 Driver 脚本](actual-codex-manual-I/actual-manual-compact.ts) 使用用户刚完成的独立官方订阅，精确 v0.173.0，不用 Model Hub、真实业务、官方角色正文或方法文本。两个新独立 native thread（GPT-6.2-sol/high 和 GPT-6.1-sol/high）都通过 exact model/effort ack → 实际前置 READY（不在用户输入/早期可见回复泄露保留标签）→ **实际原生** `thread/compact/start` → 同 thread/turn 的 contextCompaction item/terminal → 不重注入角色／答案的后续实际文本回合。两个样本各 2 个普通短文本回合、1 次手动原生命令，6/6阶段实际通过、0工具或子任务、原 PID exit0/无 holder。[实际结果](actual-codex-manual-I/actual.json) · [独立关闭后的原生历史安全投影](actual-codex-manual-I/closed-rollout-projection.json)：两条准确本轮 thread 的 `compacted.replacement_history` developer 角色均包含与原合成静态角色精确相同的内容，该角色行为在后续实测正确、不传回显式答案。检查仅观察准确本轮的已关闭 synthetic history，未留存原始历史、developer 全文或其他会话；本地原生记录不是供应商请求体。

本次达成实际手动 subtype 与原生静态角色保续的实证，不是原 F10 实际同轮自主自动压缩、正式 Work 当前 MD 的真实再读、宿主 Gate/权限、旧操作去重或完整 I/S，故 A089 仍部分。A065 已有 [DEV109 实际两轮用量](../M17-M18_DEV109_20261209/README.md)，正式同 Work/Attempt 计量归账仍缺；本次不冒已知费用。A076 补两个真实批准型号，未完成全部官方执行与审核。

## 冻结实包、原型和页面

- [现行382文件源清单与 overlay](source/DEV110-source-manifest.json) SHA 0210b76f11d7ef2bcc045a00ee44687de3ffaae6f308cfed2e8282962332bbcb；仅6个 renderer 源/测试与单独共享原型增量。macOS arm64 新冻结实包 [精确哈希/内容对比](build/packaged-hashes.json)及[实际暂存源复核](build/packaged-hashes-staged.json) asar SHA 74a5b77cba7c0a046fdb937df1f1d96d8e4935ddc8377fc6b5fc7a045eeeb26b，实际 exe SHA e443fe14bfd5836469e948910df2500861b397de69604e67b814a45b7969b630。24个 main/preload 文件与 DEV108 原字节全部一致、Native 6项 smoke 通过、原生产安全守卫不变。
- 共享 B0.12 模型搜索/缺项/显式选择原值行为同步。冻结原型 SHA 4fc1796dd27d4e2c45c4ecf7de4277df83e501fa2e2912f888108faa627e2fe8。[独立 P 证据](prototype/independent/evidence/README.md)：正确相对目录构建 Vite 与 Sites 均0；46/46独立模型逻辑测试（父31/31重叠不累加），668源文件逐SHA保持、B0.11选择历史分支源字节不变。两次独立 headless Chrome 在真实本地导航前超时，下层独立 loopback server 本机自检200而 Chrome 未到服务器；真实页面业务操作0，不宣称实际 P 点击或视觉通过。原错误布局、原缺 resources 与原浏览器失败完整保留，两个准确 PID及四端口已确认释放。未关闭浏览器安全，未重复启动。

- **独立真实 App E 受控配置数据（不是实际供应商检测）**：两独立新根均通过实际 AgentService 合成两 provider Profile 和一自定义原 V1 准备（官方原件6+唯一团队保留），使用既有 public local preset 的产品正常无 Key 分支及受控配置模型元数据，绝无发向其 endpoint 的调用、secret、实际 login 或资格。第一轮 [真实导航与原 CDP wheel 超时](actual-config-E-v1/actual-edit-ui/result.json) 仅三输入打开 Bots 后一次滚动未获回执；确切 screenshot 可见列表已移动但不追认回执，未选模板／保存；[独立后验](actual-config-E-v1/evidence/independent-v1-closed-readonly.json) 确认170表的原业务、128原文件、V1及41安全/业务类别全0均保持，原 PID98796 正常退出0，原失败不重发。
- 新独立第二轮按根因改用真实库搜索直接筛选唯一合成模板而不是滚动，把原定位红收敛到[真实初态1/1](actual-config-E-v2/actual-edit-ui/result.json)：实际点击库、搜索、选行、切换模型与 Skills，读取 V1 显式模型 original-slate/high，当前可选两合成 Profile、目录/当前选择和 native not qualified 的真实状态与持久配置一致。[真实初态截图（macOS arm64，浅色，2800×1800）](actual-config-E-v2/actual-edit-ui/initial-v1.png)；不是两真实订阅 offering 的 App 操作。后续真实原生下拉所需准确 BaseWindow 未获得连续前台，CUA 准确包路径返回 cgWindowNotFound（-10005），按 guard [停止且不替代](actual-config-E-v2/actual-orchestration/native-1/cua-observation.md)。本轮未实际选择 B、未搜索新 offering、选择新档位/保存/重开 V2 或历史 UI；原 13 个纯 CDP 输入为导航／库搜索，原生输入 0。PID4595 正常退出0、renderer错误0；[准确独立闭库](actual-config-E-v2/evidence/independent-v2-closed-readonly.json) 同170表原业务无变化、128保护文件无变化、41安全/业务项全0、原 V1 exact ID/digest/目标、quick_check=ok、无 sidecar/holder。两次 App 尝试的红和局部正向明确区分，不计整例、不再重试未知原生窗口。

## 正式结论、边界及接续

本班新增正式整例 0。当前唯一执行账：整体 **61/187（32.6%）**，M17 **39/108（36.1%）**，M18 **22/79（27.8%）**；其余当前部分/阻塞按原判据。新增真实 Codex 两模型原生手动压缩、真实登录目录 I、模型配置不静默回退 U、实际初始模型页面 E 与相应构建/原型证据均独立分账。未将研究、合成 provider、构建、启动、视觉或子测试计作正式整例。下一优先 M17：保持真实账户及权限隔离，完成共享受管资格和自然自动压缩/当前读取与确定性 Gate，真实 Work/Attempt 用量 A065 的端到端连接，随后按原业务场景批量验收。需要本人的系统安全前置集中最后；当前 CUA 不可识别窗口不绕过。未安装日常 App、提交、推送、合并或发布。
