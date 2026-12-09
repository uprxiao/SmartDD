# DEV40–DEV40b：实际纯文本 AI 草稿、真实响应兼容修正及集成验证（2026-12-08）

保持评审 R1.0/T2.0/A2.0/B0.12 不变，非额外运行工具或软件写权限、非最终发布。独立 Codex 订阅当前仍未登录；原 DEV38 连接结果 UNKNOWN 继续保存，不换键或重发。此批均为其他明确的新纯文本合成草稿意图，无真实用户项目或内部官方目录外发。

## 1. 实际前置与两个真实红点

- 已授权的原 Model Hub 精确 API 一次不带认证、不带请求体的 [HEAD 连通性观察](DEV40-provider-reachability-only/head-result.txt) 为 HTTP405、TLS 核验0；这只是通路，不等于模型可用。使用历史独立 DEV34 已真实完成的原 Profile/供应商 check metadata（[选定投影](DEV40-provider-reachability-only/previous-verified-metadata.json)；原批真实草稿发出0），在全新私有 SQLite 以当前实际 `AgentService`/`ProviderService`/`BotDraftService` 执行。实际外部凭据只驻留本次短生命周期的单请求桥，App/测试进程仅合成 sentinel，没有读取或复制日常认证、原真实 DB/secret。每次一条精确纯文本请求、无 tool、无自动重发。
- **DEV40 原实际红：** [上游原回执](DEV40-provider-reachability-only/bridge-receipt.json) 为唯一实际非流式 Opus 请求、HTTP200、实际准确型号、`end_turn`、完整响应 contentTypes=`thinking,text`，不是未知；[真实本地结果](DEV40-provider-reachability-only/actual-i-result.json) 为 `ProviderRequestError`，未保存。根因：原解析器要求全部 content block 为 `text`，合法推理块导致最终文字丢弃。记录型式/摘要不记录实际思考正文。
- **DEV40a 修正：** 仅识别普通最终 `text` 和已知形状的 `thinking`／`redacted_thinking`，后两者完全忽略，不复制、回传或保存，仍严格拒绝任意工具、未知／格式错、无最终文字、错误型号、非完成结束、最终文本含凭据。明确不触及 Native 工具执行或普通模型连接规则。[保留原5项红](DEV40a-thinking-draft-red/vitest.json) 与[修正后151项](DEV40a-thinking-draft-green/vitest.json)。真实终态后的独立复验 [DEV40a 实际回执](DEV40a-real-draft-retest/bridge-receipt.json) 再次完整 `thinking,text`，原协议解析已通过，发现实际候选 JSON 不满足原严格 Zod 结构，[第二原红](DEV40a-real-draft-retest/actual-i-result.json)；当轮未留候选原文字或字段问题，一律不猜具体失败字段，不把该次当完成。
- **DEV40b 修正：** 在原纯文字草稿系统输入中附实际严格 Zod 合同生成的 JSON Schema，明确文字字段类型、必填/不重复、团队唯一负责人条件及拒绝额外字段；不放宽原 schema。错误只显示已知公共字段或额外字段／结构，不回显供应商原数据。原两红[原缺 schema](DEV40b-schema-red/vitest.json)，首次测试错误为断言假定 JSON 对象键顺序（[原观察器红](DEV40b-schema-green/vitest.json)），修正为实际解析结构不改判据，最终[153/153](DEV40b-schema-green2/vitest.json)。

## 2. 实际独立新请求正向复验（I 层）

| 实际操作 | 同源真实结果 | 证据及限制 |
| --- | --- | --- |
| B003 草稿预览及取消 | 新精确 schema 纯合成书单输入，Opus 完整 `thinking,text`，六字段类型正确、无额外字段，roleKeys=`editor`。原实际 `requestId` 同键回原结果；异键意图/所有者拒。取消后六官方模板及全部物理业务行数／原模板摘要不变，0 正式 Work/Task/Run。 | [第三实际独立终态](DEV40b-real-draft-retest/bridge-receipt.json) · [真实集成](DEV40b-real-draft-retest/actual-i-result.json)；只有实际生产服务 I，不代 E。 |
| B003 另一个全新草稿并显式采用／保存 | 合成邮票编号清单实际生成独立草稿，预览与同原 key 回执均不写。先无来源保存被拒；实际显式另行保存时恰增一个 local 模板和 V1，原六模板／版本摘要不变，Skill 空，0 Work/Task/Run。关库重开确认同一模板 ID、版本、原 `draftSource` 及实际模型内容摘要。 | [实际源回执](DEV40c-draft-adoption-I/bridge-receipt.json) · [真实服务/SQLite](DEV40c-draft-adoption-I/actual-i-result.json)；本地授权测试动作不是实际用户 UI。 |
| B010 非研发团队缺项草案 | 原计划含真实官方目录的实际发送在自动安全审查被拒，**0 发行**。完全另立纯合成目录（仅虚构日期/温度标签模板，无任何官方或真实业务配置），实际 Opus 只返回缺失「纸质清单校对员」「纸质档案编目员」，templateIds=[]、lead=null、无多余字段；实际预览、取消，原两个自建合成模板不变，0 团队/成员/Work/Task/权限写。 | [原拦阻](DEV40c-team-draft-I/authorization-rejection.txt) · [合成目录贯通](DEV40d-team-synthetic-I/bridge-receipt.json) · [实际 I](DEV40d-team-synthetic-I/actual-i-result.json)；**不替代真实官方目录外发场景**，如需要则另获本人明确授权；未绕过工具拒绝。 |

五个实际外部请求分别是两次已知完整但应用拒绝的红、三次独立正向（B003取消、B003采用、B010纯合成）。不是自动重复未知请求；均实际 HTTP200 完整 end_turn、已关闭，真实账单未核、不能当零。没有实际 Native／正式 Work 执行。本批只归档最小安全响应型式、摘要和结果，不记录供应商原思考、原始响应、原密钥或私有数据库。五个准确桥 PID／监听均已独立释放，[资源回执](DEV40-resource-release/exact-release.json)。

### 后续明确授权：原 B010 官方目录（2026-12-08 14:38 SGT）

用户在前次安全审查拒绝后明确答复「允许仅上述目录摘要」。[授权原范围及精确请求/目录摘要](DEV40c-team-draft-I/user-authorization.json)，仅六个官方模板 ID、版本 ID、名称、职责摘要、roleKeys；不外发角色正文、Skill 正文、凭据或真实业务。前次原审查阻塞仍保持原历史、零调用；这次新授权单独由独立桥再次核限定字段和准确冻结 body/catalog SHA，在独立私有 fixture 发行一次（非未知重发）。[真实上游回执](DEV40c-team-draft-I/bridge-receipt.json) 为完整 Opus HTTP200，准确模型/end_turn，无 unknown；[实际 I](DEV40c-team-draft-I/actual-i-result.json) 确认真实六官方模板原目录、缺项仍精准两个文档角色、`templateIds=[]`/`leadTemplateId=null`，预览去重及真实取消后原六模板和全部业务行不变，0团队/Work/Task，原材料不冒新建；[独立资源释放](DEV40c-team-draft-I/authorized-release.txt)。累计至此本批六个独立已知完整外部纯文字回执（前五 + 此次），账单未核。原 B010 真实官方目录 **I** 不再缺授权；实包正向 E 仍需实际选择/生成/取消，审批不等于验收通过。

## 3. 最新冻结候选

- DEV40a 源清单 SHA `c3de604c4df8c35fc25687b738c9183faee704e419c585aa45fd675e9f6c2550`，asar `fd36f726ede8a7a8698cfd0d8fa56fceb86d9e6468f802b2ea2409ef5abbd39d`，两类型0、实际原生 smoke 六项，定向及 [263通过／1条件跳过](DEV40a-frozen-regression/vitest.json)。
- DEV40b [冻结源码清单](DEV40b-source-manifest.json) SHA `55a4311f351d73d775e3d05852a847c2c0083db6f4e2950f27ebc7a391a42d6d`，343 准确生产/测试及定稿资产路径；源覆盖归档可复现。[真实隔离包及六项本地原生 smoke](DEV40b-build/output.txt)，asar `08729a3b0d56591aa97b6e180ddbe61ca8e39926ec728d7002d7e4595ddd6134`；两类型0，[当前冻结源较广回归](DEV40b-frozen-regression/vitest.json) 11文件265通过、1既有条件跳过、0失败。该跳过是独立实际 OS 限定本地惰性文本候选丢回执用例，前 DEV37/38 的独立实际证据保留；这次不把跳过算通过，不外推原生项目写入。全部本轮源变更精确暂存并逐路径验证。
- 当前准确 DEV40b 全新隔离真实 App 已补两项局部 E：[实际页面](DEV40b-fresh-app-draft-ui/actual/result.json)。从真实全局 Bots 新建 Bot／团队模板，打开 AI 草稿，无可用 Profile 时选择项仅占位，实际输入合成文字后「生成」仍禁用，实际取消回原表单；原六官方模板、唯一团队及全部业务行在前后/关闭后逐项相同，真实无账号/secret，未发任何模型；实际 PID97325 正常退出0、无 renderer 错，独立监听释放。
- 正式 B003/B010 已新增真实服务 I、局部真实 E 负向和软件回归；原实际 UI 选项及执行/保存/取消还需真实 E（DEV34 原 native cgWindowNotFound 未绕过）。原 187 条完整用例计数不变；详情见[唯一联合正式账](../../执行与缺陷记录.md#a20-正式联合执行账)。不安装日常 App、commit/push、合并或发布。

[归档清单](manifest.json) 逐文件固定摘要，不包含凭据、数据库、HOME、实际思考原文或未获准内部外发数据。
