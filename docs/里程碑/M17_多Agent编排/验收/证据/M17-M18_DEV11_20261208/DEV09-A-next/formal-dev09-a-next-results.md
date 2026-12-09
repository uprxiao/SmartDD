# M17 A2.0 A067–A108 DEV09 局部正式验收汇总

冻结源码 SHA 4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2；全245+19相符，私有源码树对比仅已声明两测试文件。
按42个唯一正式ID记账：39 PARTIAL，2 FAIL（A099、A102），A094已通过结构原件1保留不新增；整例新增PASS 0。
执行账：{'total': 85, 'pass': 77, 'fail': 8, 'distinct': 79, 'businessRed': 2, 'fixtureRedPreserved': 6}（实际distinct最终77绿2产品红；6原夹具失败保留并仅修正相关用例；不计未选子测试）。
阶段一逐步证据：phase1-results.md；阶段二逐步证据：phase2-results.md。A077/A085另同版补验见汇总JSON。

## 实际产品红
- A099：无QA用例及产品业务覆盖的官方功能计划实际通过，再实际独架PASS后仍成功reserve正式QA（prepared，未发行native）。
- A102：新功能V1真实独架FAIL后同任务V2申称普通Bug四事实，后续实现审 gate误为NOT_REQUIRED；真实旧review依赖仍拦QA，不能说已越门派发。
- A104：合法同binding原全文读取的显式hash-only复用接口/receipt缺项，安全重读不得冒正向通过。

## 原ID逐项

- M17-A067 PARTIAL：F8实际 provider 原用量和真实并行 native 样本不可核；本地事务实际、双连接但非两排他 OS 进程，测试估算不是默认/硬费用。
- M17-A068 PARTIAL：F8真实批准客户端/供应商限额停止、原 native 请求/真实部分输出、App反馈 E 缺。
- M17-A069 PARTIAL：实际本人决策/端到端 App、旧 unknown 的真实安全清收和重预检供应商缺。
- M17-A070 PARTIAL：真实 Driver 许可、加载、实际使用/附属/原始相关工具与原生 session E/S 缺；仅文件送达不可认 R32。
- M17-A071 PARTIAL：真 native 有效ID/旧缓存/项目同名 namespace trace S 缺，非真实全链。
- M17-A072 PARTIAL：真实每驱动强制 ACL/S 及合法 scratch、同场正负控制缺。
- M17-A073 PARTIAL：同 nativeId 关闭再开、原投影缺失/重新投影准确旧冻结包、真实读取未执行；不能计完整 U/I。
- M17-A074 PARTIAL：真实 native 规则装载/条件方法选择/获准工具，裸cwd Registry 反证和真实 E/S 仍须独立。
- M17-A075 PARTIAL：真 driver 的 ACL/在途 broker 拒绝/历史重开 E/S、独立W运行隔离与真实权限撤回（此例是同W另一子）缺。
- M17-A076 PARTIAL：实际原生模型/effort/身份和业务审核 E 缺。
- M17-A077 PARTIAL：六岗真实共同业务 E/S、F2 28AC及所有独立原生专业结果未执行。
- M17-A078 PARTIAL：真实自行配置页面、两独立专业模型工作/实际证据、真实只读执行及交付 E 缺。
- M17-A079 PARTIAL：App 真实启动配置/旧普通外部合法既有入口未实际点击或连接；E缺。
- M17-A080 PARTIAL：真实 UI 群四块/任务详情/切换、真实角色和实际截图/原生样本 E 缺。
- M17-A081 PARTIAL：真实 App 文件按钮/面板与真实 native lease/撤权 S/E。
- M17-A082 PARTIAL：loopback 浏览器/原面板、真实 Work 工具链、PTY/PID/隔离退出 E/S 缺。
- M17-A083 PARTIAL：新/旧实际打包App双进程真实迁移和真实native/S/E，旧实际用户DB未使用，合成生产形状非用户真实备份。
- M17-A084 PARTIAL：实际负责人/产品准备与实际下游专业交接 E、实际原生文件投影缺。
- M17-A085 PARTIAL：全部模板类型、实际Git验收、真正原生固定入口/ACL、完全正式E缺。
- M17-A086 PARTIAL：实际两作者/独立评审native会话、Git操作、INDEX真实UI与强制权限E/S缺。
- M17-A087 PARTIAL：真实stage-only及OS进程强制中断/重启S、新版合法作者native和真实手动继续未执行。
- M17-A088 PARTIAL：真实原生三driver系统/开发者通道、真实RoleContextReceipt及E/S缺。
- M17-A089 PARTIAL：两批准Codex目标每种真实手动及自主同轮自动压缩、原生工具/真实权限证据S全缺。
- M17-A090 PARTIAL：Opus/Flash 实际 SDK 原生授权/手动与同轮自主压缩以及真实S缺。
- M17-A091 PARTIAL：AGY三项真实原生证据、实际模型S均缺；stdio仅adapter协议。
- M17-A092 PARTIAL：真实长轮原生压缩、真实权限/effect/S/E及实际重复通知代理链缺。
- M17-A093 PARTIAL：真实native压缩/同binding合同h2、App重启手动继续、真实恢复配置回执E/S缺。
- M17-A094 PASS_CARRIED：DEV07-fixes formal F11结构U/I PASS原件继续有效用于既有范围；本次无重复执行/不新增计数。核心 AgentRunService/ManagedContext/driver/permissions/capabilities全部SHA相同；AgentStore 唯一差异是非context finalReply getter，BotContext新增rejected-plan动态资料不在当时第四独立测试协议。不是未来实际native通过。
- M17-A095 PARTIAL：真实各模型/Profile/CLI/SDK/权限版本匹配、实际配置漂移重设和真S证据；当前仅schema/受控adapter及缺证拒绝。
- M17-A096 PARTIAL：真E与所有事实/实际原生专业消费、等价显式去重完整再验；已知A099/A102关联质量合同红。
- M17-A097 PARTIAL：真实负责人自然计划及正式 Host/native E 缺。
- M17-A098 PARTIAL：真主架实验和正式原生作者/独架/QA执行、S/E缺。
- M17-A099 FAIL：产品红：plan-validation/quality-service waitForKinds对同目标已存在gate核验，整个 cases/coverage 未出现时不强制；真E/S也尚缺。
- M17-A100 PARTIAL：真正原QA/研发、实际授权独立专业会话、真实业务修复回归及真实交付S/E缺。
- M17-A101 PARTIAL：真实App ON、真实QA/原独架同版本审核及完整复验/交付E/S缺。
- M17-A102 FAIL：产品红：重标后 review applicability只核当前版本事实，未锚定同Artifact早先明确FAIL；真实派发没有发生。完整E缺。
- M17-A103 PARTIAL：真实三driver精确路径/操作/合法读写和受限S、E与撤权在途缺，非真实ACL通过。
- M17-A104 PARTIAL：缺正式合法hash-only明确原收据复用路径（安全全读正例不代此要求）；真实 E/S、权威 current gate/旧摘要实际专业行为缺。
- M17-A105 PARTIAL：真实原native full raw、实际通知唤醒与App展示E缺。
- M17-A106 PARTIAL：真原生工具/实际安全拒绝/真实独立Work（本例是同W独立节点）、完整E缺。
- M17-A107 PARTIAL：真实独立native作者/QA环境、自身validator与真实原生沙箱安装及正负控制S缺。
- M17-A108 PARTIAL：B21既有U/I不重做问题；真实App/native容量及两类等条件同质量对照、完整计量E/S缺。

## 资源及证据
- 全部11次独立runner进程句柄已等待退出，无真实App、真实provider或PTY；实际fixture Node/Git和stdio已settle。源码树和已保留每次fixtureSHA均复核。
- native文件broker未提供的2个定向M01为inherent skip，不能计S；全局process probe未执行。
