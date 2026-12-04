# R11 单一私有宿主适配 Role Skill：真实 native 消费及冻结代码评审

## 样本边界、来源与授权

这是研究候选中的**一项自编适配 derivative**，不是原样九 Skill、最终官方包、已批准生产模板或完整 M17 E07。遵循冻结 R0.4/T0.14/A0.13/round10（SHA 已核）、R9 静态审计中 Matt code-review 的 host-adaptation-required disposition，源限定到 R11 实际独立公开 Git 核证的：
- upstream https://github.com/mattpocock/skills.git，exact commit fe3b143d813e0d9f0b22531e4e4c5f239745d643；
- skills/engineering/code-review/SKILL.md；actual tree blob OID 83183e0ad36fd0eef25d37c7e483284b7e34c1f0；SHA256 9c921a8d88138a41401d8897ca1bb852088ab1b7b605cdd04edc13e3e8aab6dd；
- root MIT LICENSE actual public/local exact SHA256 0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5。本次私有自编 derivative 包保存 LICENSE 实际文本和 NOTICE.json 来源/保留原则/移除项，未复制上游 raw Skill 主体，不作最终分发权法律判断。

保留原理：固定比较目标；Standards、Spec 分轴；缺少证据不算通过。删除上游实际 tracker/setup、裸名称调用、parallel subagent、外部 issue 读取、项目全局发现/写入等执行依赖。角色只接受宿主一次显式调用的冻结 synthetic input，要求结构化两轴和具体反例，不自称测试已执行，不产生任何 Git/Issue/系统动作。随机 marker 只存在适配 Skill 指令内，输入 prompt 不含 marker。

本阶段真实模型验证已明确授权，仅使用 R4 已核配置 DEEPSEEK_API_KEY 的 DeepSeek Anthropic compatibility 路由，ANTHROPIC_AUTH_TOKEN 私有子进程 env、ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic，model deepseek-flash。隔离 HOME/XDG/TMPDIR/CLAUDE_CONFIG_DIR、无日常账户/数据，全新 session；仅继承当前已存在无认证 loopback 网络代理，不写配置值。先 native plugin validate/list 无 provider key，再唯一实际 --print 明确 slash invocation。工具全部禁用（--tools ''）、--strict-mcp-config、--restricted、--setting-sources ''、--no-session-persistence、--max-turns 1、native research budget cap $0.05。不是实际生产权限 sandbox 证明，不做外部写或原生工具批准。仅一次新实际模型 prompt，未重发。

## 实际合成 frozen 目标和宿主独立证据

私有 Git 创建两真实 commits：base 函数正确为 return amount >= 100，candidate 改为 return amount > 100。用户需求仅合成整数阈值且明确包含边界；标准仅函数名规则及 int/bool 类型标注。将实际 Git diff/base/target 原样与规格/标准传入显式 Skill 调用。

- target commit 801e13125c46009bb2a771a0c271efda0a117fe0
- target tree d3e4b7e714c8c483f07c5c1ca83422bd064f8023
- 实际宿主 Python 独立运行自编 harmless frozen 文件，输入 99/100/101，唯一失败为 amount=100，expected true，actual false。实际执行输出、Git 命令和 frozen target manifest 全保留；模型没有工具、未运行测试，由宿主提供独立判据。
- 模型执行后核真实 HEAD/tree/三个文件 SHA 及 clean status 不变；无代码修改或修复。离线 verifier 从保留的真实文件 bytes 独立重算 canonical Git tree SHA1 完全匹配。

## 实际 native role 回执与正确评审

| 判据 | 真实结果 |
|---|---|
| native 二进制 | Claude Code 2.1.334，实际路径/文件 SHA；process helper SHA |
| Native catalog | actual validate exit=0/success，provides skills 唯一 m17-adapted-review-2a9673e6:frozen-review；actual inline plugin list session scope/id/path/version=0.0.0 确认 |
| 独立 session | actual init session 034c1505-4f6a-4355-a348-cc0f123c7a53，不是 R4 session，私有新 HOME、无 resume/persistence |
| Native selected skill | init skills 和 slash_commands 均含该精确名字；另 16 native built-in Skill 可见，**不**把指定加载当排他可见性 |
| 真实模型 route | actual init/assistant/modelUsage 记录 deepseek-flash，terminal end_turn，result subtype success/non-error、num_turns=1、native exit=0 |
| Skill 内容消费 | 实际 assistant text 是一个可解析 JSON，精确回传 private SKILL-only 随机 marker（prompt 不含 marker），targetCommit 精确匹配；不是只观察 catalog 或 result echoed input |
| 结构化评审准确性 | Standards status pass/findings=[]；Spec status fail，引用实际 review_target.py，input=100、expected=true、actual=false，指出 >= 变为 > 导致边界错；decision=request_changes，匹配真实宿主反例 |
| 权限/作用边界 | actual native init.tools=[]、mcp_servers=[]；0 model tool_use，无 Web Search/Fetch，实际 frozen Git target 无改动 |
| 原生用量 | native result input_tokens=2193, output_tokens=211, thinking_tokens=69，native reported estimated total_cost_usd=0.01624，modelUsage.costBasis=unknown；原生 stderr 实际 warning unrecognized_model deepseek-flash 保留。原生报告绝非严格物理模型身份或真实账单 |
| 清理 | exact process PID 99461/birth darwin-proc-v1:1796258426:781254，实际 initial running、groupAfter stopped/[]，再读同 exact group stopped，私有 runtime 删除；无日常账户/安装/生产改动 |

**本次实际通过一项研究候选**：限定 Matt review 原理的 own host-adapted Skill 在真实 Claude native private session 明示加载并实际被模型消费，结构化两轴与宿主冻结目标独立反例一致且零工具。仍不能据一项封包和一轮回答推定全部九候选的动态依赖已闭合、正式官方适配/装配、角色排他/模型隔离、M17 E07 集成或者严格跨模型/真实费用已完成；任何其他角色逐项另验。

## 精确证据与离线复核
- attempt-001/fixture 完整自编适配 SKILL、plugin manifest、NOTICE、源 LICENSE、synthetic spec/standard/code/diff、实际 explicit prompt（不含 marker）。frozen-target.json 全文件 SHA、实际 Git commit/tree 与 host red；不复制上游原始 Skill 内容。
- actual native-stream-sanitized.json（内部 thinking/signature 正文不留，仅相关 metadata/hash，原生 usage 与最终 assistant 文本完整），native-stderr、command-trace（实际 argv、cwd、变量名称、process/exit）、result.json 及 secret-scan。
- 两次独立离线关联 native catalog/slash/模型 session/结构化输出、Skill marker/输入、实际 host 缺陷和精确 Git tree 重算；verified.json 逐字节一致，replay-offline.sh 实际通过。**没有第二次模型请求或 native 重跑**。
- 所有本次 actual key/proxy 值和变体内存扫描通过，无明文秘密；runtime 删除后 exact native group 再核停止。清单及来源 hashes 完整，未修改 production 或安装。
