# D15 长期 Bot / 团队记忆、实际模型消费与上下文收敛专项

2026-12-04，基线 `ae18e0007ae7474ff4484d89aabf754c021f0f9c`、M17 R0.11/M18 R0.8/Bot B0.9。三 Agent 轮次中本组仅负责长期记忆。**不改生产代码、真实项目数据、共享文档/原型或暂存区；不是正式 Bot/App 或系统隔离验收。** 全部输入/工作收据/成员/项目/业务规则为临时合成普通文档任务，实际模型使用此前已有明确配置的 DeepSeek 官方 Anthropic 兼容路径；没有发布/外部业务输出。每个真实模型是独立私有 HOME、`--no-session-persistence`、单次新提示，唯一允许 Skill 工具，不重发旧或未知请求。

## 1. 结论

- **14 个实际 Claude Code native model sessions、14/14 正常终态、14/14 严格判据通过、14/14 session ID 互异、14/14 独立进程组已停止。** 其中 `deepseek-flash` 13 次，实际目录明确返回的 `deepseek-v4-pro` 1 次。D13 的 `to-spec`/`retro` 冻结研究适配 Skill 完整 SHA 一致，每回合实际 native Skill 工具确切一次成功，marker 只存在于 Skill，不在用户提示中。不是新的正式包发布，也不把 native CLI 报告解释为硬件/模型物理身份独立证明。
- 本轮候选 host 主实验 **22/22 实际判据**（原始 `summary.json` 为23，其中 `bounded-priority-and-byte-budget` 有冗余 always-true 条件，明确剔除，不改写原始日志；紧邻真实长记忆断言实际执行，补验和离线审计重新计算）；模型升级补验6/6（含1项重算），经验提炼3/3。离线独立读取全部 native tool/results/session/模型 receipts 重算14/14；重复或交叉判据不相加成产品验收率。
- `SQLite integrity_check=ok`、`foreign_key_check=[]`，80 个不可变版本逐对象 SHA 全一致。存储与实际模型消费为分层证据，不代表真实产品数据库或操作系统权限。
- 权威汇总：[verified-aggregate.json](verified-aggregate.json)，原始主/Pro/提炼：[summary.json](summary.json)、[supplement-pro/summary.json](supplement-pro/summary.json)、[experience/summary.json](experience/summary.json)；脚本、各回合提示/上下文/客观期望/native 收据/终态/实际判据和模型用量均可追溯。

## 2. 真实长期使用的逻辑任务链

两个隔离项目 alpha/beta，同一模板独立实例 A、B、C；实际多个独立 session，逻辑模拟跨工作时期，不宣称已经连续日常使用多天。候选 host 按项目/团队/实例 ID 检查归属，仅提供有效版本的结构化上下文，不用 provider 原会话作记忆存储。本轮记忆消费是实际选择后**宿主注入的内容**，Skill 加载另有真实 native 工具收据；不冒称正式 Bot 的记忆工具或 ACL 已联调。

| 流程 | 真模型实际行为/宿主候选验证 |
|---|---|
| 01 学习建议 | 根据明确 owner 事实输出结构化团队规则 v1 与 A 的私人标题；宿主比对真实 terminal + Skill + 规则字段正确后，写私有记录；团队提案待批准不可读、不能由 model 自批准，独立合成 owner 确认后激活。 |
| 02/03 同题无/有记忆 | 无记忆组实际 3 个业务字段均 `null`，遵守未知不猜；有记忆组同一业务问题 SHA、同 Flash/同 Skill 读取已批准2条，严格得到团队前缀 QUILL-29-Z、A 私人标题、筛选排序 `[D3,D1]` 及2条精确版本引用。**不是无记忆模型失败，而是无法获得业务答案。** |
| 04 同团队 B | 新独立 session 实际得到共同 v1 与 `[D3,D1]`，A 私人标题 `null`；宿主拒绝 B 直接读 A 私有、跨项目 C 读 alpha。选定上下文不含 A 私有内容。 |
| 05 owner 纠正 | 明确 owner 当次更正 v2，与旧 v1 同时提供；模型正确采用 AZURITE-84-Y / verified / 3，排序 `[D6,D4]`。候选写入未批准前读仍 v1；审批后 v2，旧对象可按受准历史读取但不当作当前版本，过期 CAS 写入拒绝。 |
| 06 重启与模板 | 实际另起 Python 宿主选择进程并重新打开磁盘 SQLite/对象；同一 A instance 模板 v1→v2，新的实际 native session 恢复私人 v1 与团队 v2，输出 `[D6,D4]`。未改写旧版本，不用原 provider session。 |
| 08 跨项目 C | 同模板独立 beta C，真实得到本项目 PLUM-73-V / queued / 1、C 标题、`[D7,D9]`，上下文不含 alpha 历史或私人信息。 |
| 09/10 长记忆 | 批量72份批准但无关的办公告示笔记，含4份完全重复；相同业务问题、同 Flash 的全量可读 vs 相关预算，2条相关与70条去重全量均给出规则 v2、私人标题及 `[D6,D4]`，引用同2条。 |
| 11 撤回/退役 | owner 撤回 alpha rule，新的 B session 真实3业务字段均 `null`；宿主拒绝退役规则历史重读及撤权 A 再选/读私人。退役不等于永久删除，也不能撤销已经发送给外部模型的历史内容。 |
| Pro 补验 | 官方目录 HTTP200 实际返回 `deepseek-flash`、`deepseek-v4-pro`。主脚本仅识别 `deepseek-pro` 而未匹配，未发该 alias；按确切目录 ID 另开新 C 任务，手动模板1→2、模型 Flash→Pro，保持稳定实例和相同2条对象/引用，业务问题及完整 prompt SHA 均与08相同。实际 init/assistant receipts 均 `deepseek-v4-pro`，新 session 仍严格 `[D7,D9]`。未重新发送任何已发行/未知 operation。 |

## 3. 记忆提炼与真正团队经验积累补验

[experience](experience/)。32份合成已完成工作收据、原始 JSON 6833 UTF-8 bytes，包括 owner 明确长期规则、撤回冲突、重复确认、未批准草案、一次性日期和交付内容。真实 Flash + D13 冻结 `retro` 提炼得到恰好 **3** 项可长期使用的团队候选（字段顺序、证据缺失标记、日期规范），4个有效来源（含一条重复确认合并），丢弃28个不该进入长期记忆的收据。逐项核实际规则/body/source refs，只接受符合 fixture owner 确认事实的真实 model 输出。模型本身无发布权限；候选写入后新成员 D-beta 读不到，独立合成 owner 审批后才激活。实际独立进程重开只提供3条、339 UTF-8 bytes 的紧凑上下文，不提供历史全文、未经批准/已撤回/一次性记录或他人的私有标题。

新成员 D-beta 的两个实际同题新 session：无记忆正确3字段未知；有紧凑团队记忆精确返回 `source-revision, decision, evidence`、`待查证`、`YYYY-MM-DD` 及3条版本引用。实现了“成果历史→提炼建议→显式审批→另一 Bot 利用”的真实组合候选。**6833→339 是合成历史源与提炼后所选正文的 UTF-8 大小对比，不是相同任务的 vendor Token 压缩比例。**

## 4. 上下文预算与成本（实测，不作供应商收费结论）

长记忆同题、同实际 Flash、同冻结 Skill 与对应严格业务判据：70条已批准去重全量 vs 2条相关。已批准笔记72条，其中4个重复被去重；相关选择先权限/有效性，再 topic，按 UTF-8 Bytes 严格预算、保留必要版本引用；未批准草案、已被替代的 v1 和其他项目/实例内容未注入。

| 指标 | 全量70条 | 相关2条 |
|---|---:|---:|
| 注入记忆 JSON UTF-8 bytes | 28086 | 478 |
| native receipt `input_tokens` | 13501 | 4501 |
| native receipt `input_tokens` + cache read/create fields | 26557 | 8725 |
| native receipt output tokens | 443 | 515 |
| 回合耗时（秒） | 3.153 | 3.051 |
| 业务输出 + 精确 refs | 严格一致 | 严格一致 |
| CLI `total_cost_usd`（客户端估算，非官方账单） | 0.085108 | 0.037492 |

实际 input+cache 字段合计减少 **67.15%**，一组控制实验不代表通用性能或收费保证。14次 native 回合合计 receipt input uncached 72425、input+cache 139753、output 6127；回合耗时合计44.309秒，CLI 估计金额0.548964美元不是实际 DeepSeek 账单；不把 cache 字段重复计算为费用。本组验证确定性 topic/版本选择及 byte budget，未证明各供应商长上下文的真实限制、通用相关性算法、自动 summarization 保真或公式化成本模型。

## 5. 新发现及正式实现边界

- 实际读取私有候选存储的80个版本及唯一对象 SHA，发现候选代码同一内容对象被去重复用后，4个已提交的 stage 临时副本仍残留。离线 [store-audit.json](store-audit.json) 保留原始残留证据；在完全私有**复制库**验证最小安全清理：必须“已提交/批准＋权威版本引用匹配＋stage和对象SHA双匹配”，仅清理4个重复 stage，保留未批准草案和全部80个历史版本，原实验数据不变。正式实现应制定启动/定期安全清理及异常恢复，不能清除 unknown/pending 或用此作为用户记忆删除机制。
- 本轮 candidate ACL 逻辑验证 + 实际上下文选择/模型回答成立，**不证明同 OS 账号其它进程、Claude/其他 driver 任意工具权限隔离，在途会话撤权、系统隐私、已投递数据删除**。正式物理 root、批准阈值、保留/遗忘、永久删除语义和生产迁移仍需评审及真实 App 验收。
- D13/D14 已证 SQLite/内容对象准备/提交/恢复只作为本轮设计因子；D15 不重复把其通过数相加。D15 未作用于生产、只测试自然语言普通合成题，正式验收数为0。

## 6. 证据复核和复跑注意

- [source-provenance.json](source-provenance.json) 记录既有 D14 candidate、目录清单、D13 native harness 与 frozen 研究适配来源/SHA。
- `run_long.py` 是实际原脚本（包括明确记录的不计数冗余断言），`supplement-pro/supplement_pro.py` 是模型精确切换+独立重算补验，`experience/extract_experience.py` 是真实提炼和新成员测试，`audit.py` 是**无模型调用**的原始回执和实际存储离线重验、私有复制清理验证；`memory_store.py` 为研究候选代码，`native_runner_reused_D13.py` 为先前已证隔离 native runner 的原字节。每 case 包含提示、当次 context/期望、issued 单次尝试、真实 sanitized native JSON receipts、result、trace/usage。
- 原进程已精确清理，native 私有 HOME/runner 目录未入证据，留当前隔离 synthetic store 供检查。脚本强制固定 `/private/tmp/d15-memory` 及一次运行条件；复验必须另建真正隔离的新根并调整守卫/新任务 ID，审批与生产权限仍由当前授权确认。不要直接重新发送已发行或未知回合。离线审计依赖保留的 synthetic store 与私有复制路径，一次创建；重新审计使用新的复制目录，不清除原证据。原始 `summary.json` 等不更改，汇总纠正以 `verified-aggregate.json` 为准。
