# DEV113 · M17独立可闭项与 Codex 0.173.0 协议/权限边界复核

## 1. 不增加正式通过数

当前唯一正式联合账的 M17 共有108个唯一用例：39通过、66部分、3阻塞。逐条核缺项并对照 A2.0；剩余层级 U/I 4、I/E 10、U/I/E 13、I/S 9、U/I/S 6、I/E/S 14、U/I/E/S 13。详见 `evidence/ledger-screen.json`（包含原账/合同 SHA、每个剩余 ID 与层级）。

- U/I-only 四条：A021 必须实际前票通过与后票合法领取真实基线，真实合格角色有序写同文件；A038 F2 必须新正式软件作者、真实独审、实际集成后的后票原生接力；A043 F2 必须真实 Storage 票延期/实际自测、独审、最终冻结28AC；A073 必须多个实际会话/binding、实际完整方法恢复与消费。DEV106/108 等受控真实 Git/SQLite/宿主证不能替代它们。
- 接近 E 的 A034 已有 DEV57 四真实不同 MD/FAIL、唯一故障与真实 E 入口，仍须真正负责人按这四版本/原收据汇报，以及无关活跃 Work 的实际新进展、原换人/重置拒绝。A064 我们已完成 DEV99 四步真实受控 I、DEV70/71 原普通恢复 E，仍欠当前 F1 真实两合格 Work 同轮 E。A085 仍欠所有原模板/实际授权/ACL、原当前入口和历史全链；A097 仍欠两真实不同工作类型自然计划及完整实际受理顺序。不重复已证片段。
- 其它剩余缺项明确依赖实际资格/真实角色及专业模型、原生恢复和物理/系统权限或相应当前真 E。未发现有证全层而漏记的整例；本轮不新造弱 U/I/只读页面测试充数。

## 2. 实际新离线证据（没有启动 App 或 app-server）

独立新私有 0700 HOME/CODEX_HOME/fixture/tmp；官方本机 CLI `0.173.0`，wrapper SHA 与 DEV100 原离线生成严格相同。先前最小 PATH 缺 Node 的 helper 版本检查退出127保留；增加准确已知本机可执行目录后 version/experimental JSON schema 生成/两次 features list 均退出0。官方 `generate-json-schema --experimental` 实际输出484个公开 schema；生成不建立 thread/turn、无真实账号、供应商、工具、权限操作。末态上述四目录均0普通文件/0symlink；只留公开协议和独立证据，不归档 HOME 或完整 schema 树。

### 2.1 原生 named profile：有选择/来源，不足以证明精确生效规则

| 真实协议形状 | 结论 |
|---|---|
| experimental thread/start、thread/resume：`permissions: string/null` 与 legacy sandbox 互斥；turn/start 同理，与 sandboxPolicy 互斥 | 0.173已宣告命名 profile 的选择方式；不是已实际选择/安装。现行 ordinary 的版本白名单仍为0.169，不能因字段存在直接放开 |
| thread/start/resume response 的 `activePermissionProfile` 是可空的 id 与可选 extends；`permissionProfile/list` 分页返回 id、allowed 和可选 description | id/可选择性/来源标识不是逐路径授权或有效规则列表 |
| config/read typed Config 没有 permissions/default_permissions；允许额外属性，不能凭此断言实际完整有效 path 配置；config requirements 有 allowedPermissionProfiles/defaultPermissions、featureRequirements 等 | 选择约束/配置声明 != 独立可验证的实际强制策略 |
| legacy readOnly 策略仅 type、networkAccess；额外权限审批 schema 中 FileSystemSandboxEntry 有 path/access，access 值含 read/write/deny | 后者是额外授权的审批形状，不能当作初始 named profile 的实际读 allow/deny 或默认拒绝证明 |
| thread/settings/updated 可见 threadId、settings、activePermissionProfile、sandboxPolicy 等；turn/start response 只有 turn | 适宜在原 peer 发现原生设置漂移即停，不证明有效路径或全工具目录 |

这里没有可从当前本机 schema 独立证明的逐路径 named profile 读取白名单/禁止规则、完整生效 ACL。DEV12/D42 实际只读正控与写保护是真实旧独立证据，但报告明确不等正式 Work 逐路径读取或模型工具隔离。DEV112 真实完整 MCP 目录只余合成server的两工具、发行前同摘要，并明确 qualification:not-established；其真实性不扩张为其它原生工具/ACL。

### 2.2 不必要能力关闭：实际出现一个不可据配置宣称关闭的红

官方 0.173.0 空新 HOME 中以下14个 feature 初始均 true。一次独立只读列表在 CLI 参数明确 disable 之后，apps、browser_annotation_api、browser_use、browser_use_external、browser_use_full_cdp_access、computer_use、hooks、image_generation、plugins、shell_snapshot、shell_tool、unified_exec_tty 这12个 stable 与 deprecated multi_agent 共13个变 effective=false；**unified_exec（stable）仍 effective=true**。两次 CLI exit0，stderr均0。此为严格“都关闭”断言真实红，不是实际工具仍出现/可执行的证明；亦不能据 flags 或 read-only 宣称完整 host-only 安全。保留真实原行和完整输出摘要。web_search='disabled' 参数被解析接受，官方定义有 disabled；列表不返回其有效值，仍不算实际关闭。未尝试改变或绕过这个 stable 限制。

### 2.3 同 peer dynamic tool 是合法传输候选，不是权限

官方 experimental schema 的 item/tool/call 必要字段 threadId/turnId/callId/tool/arguments、namespace 可选，结果 contentItems/success 必需；DynamicToolSpec 是带 type discriminator 的 function 或 namespace 结构。initialize.capabilities.experimentalApi 的确是默认 false 的实验方法/字段接收协商，并非授权。真实 feature list 无单独 dynamic_tools；multi_agent_v2_dynamic_tools/code_mode_tool_search 为 under development false，tool_search 已 removed，不能猜开启多Agent/代码模式来修动态目录。

**重开连续性缺口：** dynamicTools 只在 ThreadStartParams；ThreadResumeParams、ThreadSettingsUpdateParams 均无它，start/resume/read 的 typed Thread 均没有完整动态目录回显。建线程成功不能推出工具实际声明给模型，更不能推出同原生线程恢复后的工具列表。已知目录/实际同线程恢复、每个当前原件读取和角色/方法保续均应另证；不能换线程冒原会话。

## 3. 现行生产接点与最小安全推进顺序

- 精确冻结 DEV112 最终选定8源路径与 manifest SHA 逐一匹配。`permissions.ts` 的 ordinary 已验证每回合命名权限版本只有0.169；`drivers/codex-app-server.ts` 当前受管 readOnly 使用 legacy read-only，原真实账号/模型/effort/scope + 原完整专用 MCP 目录及发行前复核保持；其 hooks/plugins/connector 等关闭只是局部策略。`codex-managed-mcp-catalog.ts` 明确目录观察不是 ACL/权限或资格。不得删除原 fail-closed 边界。
- `native-profile-probe.ts` 与 `native-profile-qualification.ts` 实际原生 Proof 是 Claude 专用，检查真实自动/手动压缩、具体原生事件、当前读和同会话恢复等。`native-qualification.ts`/`native-document-work.ts` 的 current authority、有效 launch、实际原 owner/attempt/run/turn/physical root、批准动作及排空仍独立决定是否准入。不可把 Codex 零回合账号/目录握手或 dynamic callback pos 转换为该 proof。
- **先只实现传输与可审计宿主事件，不改变资格。** R35 允许等效固定入口。只有严格本轮本机惰性合成文本下观察真实工具公开与唯一准确 callback（未知/额外/跨原事实不进业务），结合原受管资格/宿主审批/确切 current input binding 和幂等收据，才值得纳入 transport。观察实际全部不需要的工具作用面时应 fail closed；当前 unified_exec 旗标红和未证明的动态目录不可用其它高级特性补齐。协调者另行负责实际本机传输，本文没有执行任何动态 callback。
- **权限正式证据仍须独立。** 原规格 R04/R06/R34/R35、A072/A103/A107 要求实际仅准材料/操作、稳定版本、实际权限生效；限制模式与源、资源和文件实际身份均能复验。若仅文档 host-only，可单独证明真实受控宿主只读精确原件、全文/摘要、真实独立授权的宿主文档效果；这也不是任意原生读取 ACL，更不等专业项目写、实际作者/独审/测试权限。
- 未来仅在合法批准的全新私有合成项目和真实官方配置下，先获得可信的完整生效权限策略证据、实际同原生绑定及真正限定工具面；原可授权读取、受准方法实际消费、必要原生压缩及恢复的全部独立证据完成才发真实资格。未知、漂移或证明不足保持拒绝，不做未经授权的访问、不尝试替代/绕过安全控制。当前不能据离线 schema/flags 或既有目录证明 A072/A103/A107、A027/A041 或现有任何部分条整例通过。

## 4. 证据范围

`evidence/project-shapes.py` 只投影本次生成公开 schema/已留 feature 行、原案例账及8个冻结源码摘要；`evidence/schema-generation-receipt.json` 记录隔离与版本；`evidence/schema-projection.json` 记录上述形状及源 SHA；`evidence/feature-disable-projection.json` 记录实际13关/1仍 true 的原行、参数和红证；`evidence/source-continuity.json` 及 `evidence/ledger-screen.json` 记录版本和正式判据连续性。无生产/公共账改动、新业务、新模型和完整通过数变化。
