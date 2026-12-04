# R14 独立补证：新增运行候选的公开 exact commit/root tree/raw Git blob 对照

承接同轮 [source-contract] 的静态来源缺口。该组与原冻结 source-contract 独立，未修改其 42 文件 manifest；当前仅补**尚未由 R11 实际公共 blob 验证的核心及条件运行候选**，另核新增两项条件工程方法。参考-only 的路由包不扩大此轮 public blob 取证范围。实际网络只读 GitHub 公开源，不访问任何凭据、账户、用户数据，不安装、不执行第三方内容、不调用模型、不改生产/官方 Skill 包。

## 1. 真实公开 Git 获取与限定对象比对

分别从已核验公开 origin 发出一次 exact SHA fetch（depth=1, blob:none, no tags），得到实际 commit/commit绑定 root tree；随后只对该 commit 的限定包树中实际出现的 blob OID 发出一次 stdin bounded object fetch（包含每个限定完整包 raw blob 需求、根许可及祖先明确许可名称）。均使用一次性私有 bare repo / HOME / XDG / empty template；禁 system/global Git config、credential helper、askpass、交互认证、file protocol、redirect；仅继承正常现有无认证 loopback proxy 和既有排除路由，未另设代理。所有命令、实际出口、stdout/stderr 和摘要在 acquisition、compare-001/002。R10 过去 exact fetch 超时保留于原 R10 证据，本轮两源成功，不覆盖过去红；无失败重试。

| 核验 | Matt | PStack |
|---|---|---|
| exact origin | https://github.com/mattpocock/skills.git | https://github.com/backnotprop/pstack |
| actual public commit SHA1（重新计算） | fe3b143d813e0d9f0b22531e4e4c5f239745d643 | 25abb38559ddbabec563646224d09eff9a250eca |
| canonical root tree SHA1 | 2bada6442aa71ae1a1b0435911df1eff8c58046d | eaa12bbbbc665e6f160fc5de99f6af0a70ce8c9a |
| 两次具体公开读取 | exact commit/tree fetch exit 0 + bounded blob fetch exit 0 | 同样 exit 0 + 0 |
| 本轮新增完整包 | prototype（4 文件） | **13 包 / 436 文件** |
| 路径数含根 LICENSE | 5 | 437 |
| 实际唯一 blob 对象 | 5（恰为限定请求集） | 382（同一 blob 可能为多个路径共享；恰为限定请求集） |
| 实际收到完整 object 类型 | 1 commit、101 tree、5 blob | 1 commit、135 tree、382 blob |
| 路径集合 / mode / 原始字节 SHA256 / canonical OID | **5/5** | **437/437** |
| 缺少/额外 blob、其它 ref、public-only / local-only 路径、字节/mode 差异 | 全0 | 全0 |
| LICENSE | 与本地/R11 真实上游 MIT 文本字节完全相同；无新增额外许可路径 | 同样；无新增额外许可路径 |

**本轮 14/14 新完整包、442 实际路径（440 包内文件＋2 根许可）全部独立公开 bytes 匹配。** 387 unique blob；每个实际 raw cat-file 输出的长度、SHA256 绑定对应 public tree OID；本地当前 bytes 重算 canonical SHA1 和 SHA256，mode 与文件集一致。原始 blob bytes 仅存在于测试私有 bare repo 内，完成后删除，未复制第三方内容主体至归档。

PStack 13 个具体包：
- R14 新核实的四核心原包 `architect`（4 文件）、`principle-prove-it-works`、`principle-test-behavior-not-implementation`、`principle-boundary-discipline`（各 1）。
- 原 R14 运行候选条件增强 `interrogate`、`blast-radius`、`statechart`（407 文件；仅源码/脚本/fixture 原始字节比较，不执行）、`figure-it-out`、`how`、`why`、`principle-sequence-verifiable-units`。
- 新增条件工程方法 `principle-fix-root-causes`、`principle-encode-lessons-in-structure`（各 1）。

与 R11 历史实际限定独立 public blob 结果（manifest 重新核对）合并：**原 R14 13/13 核心＆10/10条件运行候选以及新增两条件方法，全部25个包现有独立公开原始内容对应。** 原 source-contract 仍是其冻结时点事实（9/13 核心），本组是后一轮补证，不改写旧 statement。五个 reference-only 不当运行候选；此轮没有获取它们剩余未核范围。PStack 0.15.36 仍是安装 metadata 的 declared version，不宣称另取公开 tag。许可/来源的通过不等于第三方动态依赖已许可、最终分发已批准、正式派生包已完成、实际模型消费或产品验收。statechart 脚本原始首次运行 install/network 仍为禁止直接执行的独立缺项，poteto-mode/arena/swarm 仍 reference-only。

## 2. 两个条件方法，实际存在且有明确显式调用要求

实际本地与公开 pinned exact 源的 SKILL.md 均通过上述比对，两个均只有一个文件、相同 frontmatter 声明 `disable-model-invocation: true`。**不是增加两个每轮默认 Skills、不是自动运行的子流程。**

- `principle-fix-root-causes`：SKILL.md 9–21 原则强调复现真实症状、回溯首次错误决定、查实际状态，区分合法状态需要处理和不应出现状态需要修正生产者；重启场景核实际持久状态，不用盲重试或掩盖错误。当独立测试/评审提供真实普通功能失败且宿主选择返工时，明确绑定 Ticket/版本/已有授权，产出 ReworkProposal（实际失败证明、first wrong decision、根因作用范围、复验路径、观测改善）。由宿主决定返工计划、相关版本失效与独立复验；unknown 先核实、环境/fixture 错误不当产品缺陷，修复范围不扩大到任意任务或外部系统。
- `principle-encode-lessons-in-structure`：SKILL.md 3、9–11 明确重复纠正优先可验证 lint/metadata/runtime check/script，不能机械化的真实判断规则则明确写规则和失败例子。仅在运行证据揭示重复失误或 guard 缺口、复盘阶段已授权时产出 RetroProposal：来源/复现、机械 guard vs judgment、正反测试、拟改变的规则/owner/revision。不要自动修改当前 gate/规范/Skill、覆盖历史、绕过关卡或发布。经独立修订批准后方可变更正式资产。

精确源锚 SHA 见 `extra-method-anchors.json`，结构化适配候选见 `additional-conditional-contract.json`，不改变 R14 原 28 包冻结清单或产品已确认范围。

## 3. 保存与复查

- `bounded-plan.json` 明确限定源 commit、完整已冻结 paths/hash/mode，含新增两项实际完整包/原 frontmatter；source-contract/R11/frozen input 哈希验证。实际公开读取的源码为 `public_fetch.py`、`public_compare_lib.py`、`crosscheck.py`，保留供审计，不作为默认新网络重跑指令。
- compare-001 是真实获取和比对；compare-002 禁网络（包括 Git lazy fetch）仅重新读同一实际已获得对象。事实完全一致，只有第一次真正 bounded acquisition receipt 和第二次已有对象事实不同。没有第二次独立网络获取。
- `verify-saved.py <this evidence directory> <local Matt root> <local PStack mirror root> <new output JSON>` 离线重关联实际取得 public tree/actual raw cat-file command SHA 与本地 bytes；实际执行两次，输出字节一致（见 repeatability）。不新联网/执行 Skill 或模型。
- cleanup.json：所有比较 command 正常 join；初次确切 fetch PIDs 均不存在；只清本次私有 bare objects 和隔离 HOME；没有 checkout 或用户数据。未检查凭据，仅已授权公开无认证 proxy；实际代理值及编码变体在本次归档扫描未出现。外部传输失败如目标来源不可用则保留实际失败，不自动其它 route/账号重试。
