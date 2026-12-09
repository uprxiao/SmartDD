# D12 · M18 右工作区 / 实例版本、技能复用与隔离技研复核
2026-12-04；HEAD ae18e0007ae7474ff4484d89aabf754c021f0f9c（feature/0.1.8），见 env.txt 与 source-sha.txt。此轮严格只读现有生产代码，所有测试新建合成数据、独立 HOME/TMP/缓存，未修改共享代码、未启动实际应用/模型、未打开用户日常项目。旧实际技研与本轮候选不合并为正式完成数。

## 1. 既有实现可以复用什么
| 需求 | 当前真实实现 | 仍需 M18 接线/验证 |
|---|---|---|
| BOT-27，M14 顶栏 | `src/renderer/features/agent-tasks/workspace-panels.tsx:103–145` 已有 header portal、Maximize2/Minimize2、PanelBottom、PanelRight；`src/renderer/lib/layout/workspace.tsx:104–139` 统一右侧实际 shell、M14 文件区、浏览器、底部按键；`workspace-panels-store.ts:13–51` 按 `task:taskId`/`project:projectId` 保存 scope 独立 tabs，drawer 开时取消 maximize、terminal 侧签切 drawer 不重复开 PTY | 团队群必须新增工作→实际 AgentTask 关联，在原布局 titlebar 组件中提供既有控件；不可把 group ID 伪当真实 taskId。明确无正式任务时只显示项目文件/独立项目手动 shell（已选目录），浏览器未绑定 task 时按真实不可用/新页策略。切换工作不会停 Agent，切换/关闭/最大化面板不应改变任务归属。 |
| BOT-27，文件和历史成果 | `src/shared/files.ts:18–22,40–46` FileScope 仅 project/task；native FileRootsService + broker 发放 scope/owner-bound lease、FileOpen 支持只读。M14 diff 按确切历史 turn 选择，不退到最新。 | 权威 `artifactId/workId/taskId/attempt/version/hash` 解析为真实已授权不可变快照；不能仅相对路径指向随版本变化的工作树，更不能在旧成果不存在时显示同名当前文件。建立独立 snapshot 源注册及只读 capability；清理/归档保留可追溯记录。旧工作和当前工作切换时文件、浏览器、diff、终端上下文不会误用。 |
| BOT-27/BOT-11，浏览器 | `src/main/core/browser/service.ts:58–62` BrowserScope 需要真实 projectId/taskId/runId/requestId/operationId、授权 guard；`BrowserWorkspace` 按 task 生命周期持久页签。同项目跨任务授权仍为真实显式决策并受 run 生命周期控制。已有可靠浏览器服务和 left/center/right UI。 | 团队点击链接必须找到明确所属实际 task，沿用已有 UI 受权入口；不自动启动/派发 Agent。需求确认草案如果没有任务 owner 不假造，须明确选用独立草案/负责人实际会话 owner；切换和返回时核原页签及真正授权，不因为同 team 增授跨任务控制。历史网页通常无法重现，不应谎称现在 URL 就是历史证据。 |
| BOT-27，终端 | `src/main/core/agent/manual-terminal.ts` task shell 和宿主名义已选注册项目目录 shell，有真实终端生命周期/重复打开复用；M14 原生 UI 复用 | 群底部手动终端口径要区分项目/具体执行 Bot 的实际根，不能隐式接管 Agent 的 PTY 或把主管 shell 当成 Bot。未选目录禁用，切换任务、背景运行和关闭 drawer 测实际 PTY owner/cwd。 |
| BOT-09/BOT-22，技能 | `src/main/core/capabilities/skill-projection.ts:29–68` Registry 既有稳定来源、projectLayers、按项目 cwd 的 selection、按 run 的 Claude plugin 隔离。既有投影是 `selected(cwd)` 为主，不按实际 Bot instance revision 的 allowlist / immutable digest 冻结，已有 native 调用未自动等同 Bot 专属加载。 | 每次真实尝试冻结实际 Skill ID/version/digest；负责人仅自己的 SOP/Skill，Worker 仅自己的和强制项目规则；模型按实际项目授权/能力、有冲突阻塞；实际各执行器消费证据、缺失、重启历史及卸载需验证。 |
| BOT-17/BOT-19/BOT-25/BOT-26，模板/实例 | 既有 M18 R0.1 技研（第二轮 §3，候选 16/16、真实 SQLite 和故障退出）证明 Home journal、版本激活 CAS、故障恢复、私有目录、真实文件 digest；§2 真实 native 会话实际加载私有文件；但 Bot 正式 schema/服务与 D11 具体 reviewer instance 版本升级仍不存在。 | 先用统一模板修订、成员实例修订、当前指针/具体 B 项目关系、工作/尝试冻结 FK、epoch/version CAS 构造真实迁移增量及恢复验证。手动预览确认后原子替换来源，保留 B、私有记忆、实例 ID/归属、旧工作，拒绝版本漂移；归档不清历史。旧实验不能证明实际全局隔离。 |

## 2. 本轮既有生产模块测试
执行 `run.sh`（已安装 Electron Vitest 脚本，使用 ELECTRON_RUN_AS_NODE，独立目录），`tests.log`/test-exit.txt：9 文件 116 pass，3 文件 15 skip（native/packaged 需环境变量）；初次尝试 pnpm 命令触发 Corepack 下载提示即终止，改用本地项目测试脚本，不安装依赖、不利用外部服务。原输出 initial-command.log 保留。

- 真实主进程/文件/DB 函数，执行器/IPC/浏览器 engine 测试替身各以原测试边界为准：BrowserWorkspace 持久工作页签归属、独立启动记录、不替代 native 页面；BrowserService 受权与原 owner、撤权后不变更操作归属、当前 run 与旧回执、独立任务和日志；M13 SkillProjection 实际独立 DB/文件/Git worktree、作用域、并行 per-run plugin 与已准备快照。manual-terminal 的 A61 实际交互 shell 在临时指定目录，其他部分为既有 mock 或 fixture。renderer jsdom 验证生产组件、独立 scope、exact old turn、终端抽屉/页签控制、异步 Web presentation 竞态，不是打包 App 人机测试。
- 补跑 `run-native.sh`，已有 `out/native/willyou-files` SHA 见 files-native-sha256.txt（已有 2026-12-02 构建资源），根 scope 9/9 与只读 3/3 通过，共 12/12，实际临时 SQLite、ProjectService、FileSourceResolver、native broker、renderer store 和 EditorView/jsdom 事件。证据 root-scope-evidence.json、readonly-evidence.json、native-test.log、native-exit.txt。包含两个同名文件根独立，来源不可用不暗换，重开/关闭不影响其他 owner、真实只读键盘/Find/写入边界。由于无已确认本轮打包应用，WATCH_ACCEPTANCE_APP 所需 3 packaged watch 原用例未执行；留待实际成品阶段，不宣称完整通过。
- 总独立原有测试 128 通过，剩余 3 packaged 才能验证；**Bot 端到端正式通过仍 0。**

## 3. D11 新增候选小实验
`python3 bot-version-probe.py` 真实 SQLite + 本机独立目录实际写入，bot-version-result.json：10/10。固定同一秒时间、合成模板/Bot ID、私有记忆和任务引用：
- T01 同秒版本 v2/v3 单调，重复相同内容不产生新版；T02/T03 模板修改不自动覆盖、取消无写入；
- T04 确认预览后模板漂移阻塞；T05 模拟事务中间失败回滚，不变 current/history；
- T06 明确确认后升级保留具体项目 B、记忆与另一项目配置；T07 stale CAS/重复无更新；
- T08 同时新旧工作绑定明确旧修订或新修订；T09 实际关闭重开，integrity_check=ok；
- T10 真实 V1/V2 两份文件 digest 区分，后续同名当前文件改为 V2 不替代旧 V1。
这是**候选数据不变量证明**，不实现生产 API、ACL、独立真实会话、D11 Gate 或真实 artifact capability；旧 snapshot 样例使用明确不同路径实际读取，不证明最终产品磁盘不可变、权限或 OS 沙箱。旧候选脚本覆盖并发和故障退出，正式迁移/并发进程及文件 journal/capability 接线待验证。

## 4. 建议开发前必须完成的下一批最小真实技术验证
1. 选择一个最小两工作/两 Bot 场景，建立 host 持久 Work→真实 M14 AgentTask/Attempt 映射（包括确认前的负责人会话），实际 FileScope lease、BrowserScope、手动 PTY owner 复用测试；真实切换 A/B/跨项目、缩放、收起/恢复和重新打开，核物理文件与真实历史 turn。不另建文件/浏览器引擎。
2. D11 生产 schema 候选迁移和原子模板升级：真实 migration runner、两进程同秒修订、CAS 冲突、模板和 member 指针以及独立 B 关系、旧任务引用、重启、归档和写入故障；同步 .will/ 版本内容和 SQLite journal，既有 R0.1 恢复代码是可行性候选非正式服务。
3. 固定成果 ID/版本解析、native 文件只读 capability 的验证闭环（V1 同名 W2/V2、撤权、缺失/清理、重启），确认审核依据 hash。浏览器成果区分 live 链接与真实截图/保存文件（只读），不要把 live 网页当历史证据。
4. 按真实 M13 Registry/Projection 生成 Bot/Attempt 完整冻结技能集合并到实际执行器验证消费和缺失阻塞；不要直接复用全部 selected(cwd) 当成员选装的 Skills。实际 Agent/模型测试需要单独最小隔离安排和既有授权范围核对。
5. 上述通过后才进入正式 I/E/S App 集成：打包真实 UI 与三标题栏控件、群→工作区链接、新老任务/历史/重启和 ACL；系统权限/人工体验单独计，不以本轮 jsdom/原型/候选替代。如果用户希望在开发前做更深入的真实链路实验，建议分离实验 harness，不先改生产代码。
