# M17 正式软件验证与候选工作副本

2026-12-12 使用 `feature/0.1.8` 的同一冻结生产验证器和本机固定镜像。作者自测及独立 QA 的隔离预检均通过。对保留的 F2 历史正向 Git 提交，用原 28 项验收的实际独立运行器复跑两轮，各 28/28；负向提交在同一测试会话继续执行。历史候选证据只用于验证当前运行链，正式方向仍需现行软件 Work 的原作者和独立 QA。 [实际环境与两轮正向回执](RUNTIME/attempt-001/environment-and-positive.json)

已完成负向提交的两轮，均为 27/28，准确报失败 AC22，未知为零。正向两轮各 28/28。保留的历史 Git 工作副本、提交和引用不变，验证目录全部清理。 [正负对照终态](RUNTIME/attempt-001/positive-negative-final.json)

依据现有实现成果的真实 M14 Git 工作副本提交约束，候选校验增加独立工作树诊断。三份实包原计划在旧校验均通过，修复后的生产校验逐份准确拒绝实现任务的只读资料目录或共享目录。离线替换为明确的独立工作树及写入路径后，三份计划校验均无诊断。正式作者权限仍在原启动预检核验。 [三个原候选的精确复验](PLANNING/attempt-001/exact-three-candidate-recheck.json)

两条定向红测重现原候选假通过。首轮全组回归的三处失败来自原 A041/A043 测试夹具采用只读或共享目录的实现计划。夹具改用有效的独立工作树申请，相关五条单独复验通过，Node 与 Web 类型检查通过，全组已重新执行。 [红绿与类型检查](PLANNING/attempt-001/focused-regression-and-typecheck.json)

最终四组定向回归 194 通过、11 跳过、0 失败。已使用原固定 Rust 与缓存构建新签名验收包，待验签和真实 App 复验。复验先保留三个旧预检原拒绝回执，再确认新包正确识别不满足实现工作副本的原候选。 [完整定向回归及构建](PLANNING/attempt-001/final-related-suite.json)

第一次构建在继承的 LibreOffice 生成副本的签名校验处停止。保留原失败副本，以锁定摘要的官方 DMG 重新提取，完整厂商校验及运行版本检查通过。重新执行相同生产打包入口。 [构建阻塞及恢复](PACKAGING/attempt-001/build-input-and-recovery.json)

同一 LibreOffice 生成副本在沙箱中再次报告签名无效，按原厂商要求通过了系统环境的只读验签。已用系统签名服务重新执行标准打包，仍保留完整验签和原生冒烟。 [同副本签名对照](PACKAGING/attempt-001/signing-service-isolation.json)

修复包已通过系统验签和 SQLite、终端、语音桥、文件代理、Office、监听 6 项原生冒烟。两个续接驱动均已对准确 ASAR 完成动态表达式预检。三个原 Work 的启动复验已开始。 [签名包与驱动核验](PACKAGING/attempt-001/verified-current-package.json)

三个原 Work 在新包真实界面逐个以原拒绝重新预检。旧预检的「目标和计划」均过结构核验，新回执均在该项拒绝，三条新键均保存对应旧终结回执。候选原摘要不变、零新增正式 WorkRun 或原生派发，原隔离 App 正常退出。 [三条真实预检](PLANNING/attempt-002/actual-old-work-preflight-recheck.json)

已开始新包的正式订阅资格复验。通过后用同一原 Work 的群消息发送实际预检反馈，等待负责人自行提交新候选。

当前包的正式 Codex GPT‑6.2‑Sol/high 已重新通过真实原生资格，资格实例正常退出。正在接续原 Work 的负责人自主修订。 [原生订阅资格](PLANNING/attempt-002/native-qualification-after-worktree-patch.json)

第一个原 Work 已通过真实群输入接回原负责人 Task，并登记新的实际 Codex 原生回合。 [首个真实续接](PLANNING/attempt-002/first-native-correction-issued.json)

第一个原负责人回合正常结束。第 7 版因缺少独立工作树被拒，第 8 版因字段格式错误被拒，第 9 版候选通过。实施节点申请独立 Git 工作树并列出 9 条写入路径，独立 QA 计划覆盖 AC01–AC28。原确认稿及预检拒绝可追溯，同一 Work 未新增正式 WorkRun。第二个原负责人回合已发出。 [实际修订回执](PLANNING/attempt-002/first-native-correction-result.json)

三个同一原负责人回合均正常结束，分别有一版通过候选校验。样本 1、3 均保留正式软件实现、独立 Git 工作树的写入范围及原 AC01–AC28 独立 QA 计划。样本 2 提交了准备方案和 QA 用例计划，正式实现与独立实测未进入候选。三条原确认及历史拒绝均保留，正式 WorkRun、执行尝试和委派零新增。隔离 App 正常退出并释放监听。 [三个原负责人回执](PLANNING/attempt-002/three-native-corrections-result.json)

两份完整候选继续真实启动预检。首轮驱动在启动 App 前发现闭库观察工具留下空 WAL 和 SHM。确认没有占用后用 SQLite 正常结束检查点，数据库摘要保持，`quick_check` 通过。恢复后，两份候选均通过「目标和计划」，原拒绝收据及新候选摘要可追溯。原生角色 Profile 或模型资格不齐，原作者或独立 QA 缺与当前候选匹配的获准验证配方，两次启动预检仍拒绝，未派发正式任务。隔离 App 正常退出。 [两份完整候选的启动预检](PLANNING/attempt-003/corrected-candidates-live-preflight.json)

样本 2 通过真实群回复接回同一负责人，明确候选仍须覆盖原确认的完整交付和独立验收。第 6、7 版被拒，第 8 版通过，保留实际软件实现、独立 Git 工作树及 AC01–AC28 全部独立 QA 判据。同版「目标和计划」实包预检通过。角色 Profile、模型和验证配方的缺项继续阻止正式启动。两次隔离 App 正常退出，闭库检查通过。 [样本 2 完整候选与实包预检](PLANNING/attempt-004/coverage-correction-and-preflight.json)
