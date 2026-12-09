# B063/A083：旧真实 M16 包 → 现行正式新包（只读分析）

## 可做范围与不能替代的缺项

- 旧包是真实历史打包 WillYou 0.1.7 arm64，而非模拟旧 schema。归档路径 release/m16-local-trial-c2dcfab9f/mac-arm64/WillYou.app，提交 c2dcfab9fa5368ceb4ac35086abe5c35ad5c8b4c，实际 asar SHA256 76e7569041da00a3385f669f56d9f5ddfc914efca43551ccfce471074a61f77c 与安装回执一致。只读实际 ASAR out/main/index.js：old42迁移标识全存在、新12个全不在；实际 entry SHA 8284a5098362dd1d23b5f4357ff52c32bfbff9a5ce90cc63d75177b7c8d7bae1。未读取日常实例/备份数据。
- 旧 idx0–41 全 journal 记录与每份 SQL 字节 SHA 对 DEV18 前42完全相同；新尾 idx42–53=12（同目录 JSON）。新实际包以协调者最终核准构建 hash 为准。两代源码都使用原 openManagedDatabase/physical .database-access.sqlite。
- **B063 高可做**：两个独立自有物理旧库可由真实旧包产生项目、未发送普通 Task、真实暂停 M16 计划、自建纯 Markdown Skill/旧 Registry；无模型执行。真实新包迁移、配置团队/实例/记忆 E、重开、旧客户端拒绝、独立迁移失败和恢复可组合各层，实际执行后才归账。
- **A083 条件推进**：可补真正两版本包迁移、备份、排他维护、旧普通任务草稿/保存计划。原 F0 明确已有 M16 accepted、未完成/unknown 及实际原注册 worktree，后续真实已受理继续/取消；旧未发送草稿无 accepted turn，disabled plan 无 accepted occurrence；仅建自己 Git 文件夹不算实际已注册调度工作树。旧 schedule.runNow / agentTasks.submit 会派发，当前不调用。不得借此完成 A083 原合同。

## 最小真实旧数据前置（协调者未来真实包执行，本分析未执行）

每个独立 physical userData 使用实际旧包；先 own HOME、短 TMPDIR、CLI HOME、XDG 目录、独立 P1/P2 项目。核 old actual binary/PID / exact asar/目标身份；经原后台真实 E harness 启动，设置 SMARTDD_USER_DATA、SMARTDD_CLI_HOME、HOME、ZDOTDIR、CODEX_HOME、私有 CLAUDE_CONFIG_DIR 等，不承继日常账号环境。旧 index 中 probeLoginStatus:!SMARTDD_CLI_HOME，私有环境不查本人登录。禁止 provider Connect/Refresh/Probe/Check、真实模型/外部请求、本人凭据或权限扩大。旧真实包首次启动应记录42个迁移。

### 1. 项目和合法未测试引用

- 真实项目 UI，或仅作旧库前提的真实旧 App 生产 RPC：projects.create({name,aliases:[],description,rulesPath:null},[{label,path:独立真实项目目录}])；读取 projects.list/get，核原 projectId、dirId、realpath/inode、自建 marker SHA。建议两个独立项目与同名文件对照。
- 旧普通任务和 schedule save 需要实际 profile.available，不能伪插 Profile 或官方推荐冒资格。旧版支持与先前真实 B002 一样合法的 public-local preset **仅引用**。旧实际 agents.customToolPath('codex', 已知存在实际CLI绝对路径) 只做真实存在/版本检测，隔离 CLI HOME 禁探测登录。然后真实旧 agents.saveProvider（仅保存，不连接）使用既有公开本地 preset 参数：preset='magpie'、endpoints.responses='http://127.0.0.1:3425/v1'、authType='bearer'、key=null、models=[{id:'m16-upgrade-reference-only',name:'M16 local reference only',catalogSource:'manual'}]；旧 ProviderService.save 自己写未测试 availability，不造检查/资格/Key。随后 agents.save({name,toolId,source:'provider',providerId,models:[modelId],defaultModel:modelId,homeVisible:true})；核实际 ProfileId、installed/login none、配置引用 available（非实际模型）、provider secret_ref null、app_secrets 0。不得刷新或请求此本地 endpoint。旧 AgentWorkspace.scheduleProfile 只解析当前 provider-backed 引用和 launch compatibility，不实际启动；旧 modelCatalog 对普通非登录 provider Codex 返回静态 ready。无法合法配置则保留旧任务/计划前置阻塞。可复用 R/DEV15-A-B002-precondition/precondition-fixture.ts 字段及隔离方式，不复制旧物理库或宣称旧 App 已执行。

### 2. 普通旧 Task（仅未发送）

agentTasks.create({clientTaskId:合法UUID4,projectId,dirId,title,profileId,tier:'ask',model:保存的引用})。旧生产可信入口用登记 project/dir 自行核 cwd；AgentTaskService.create 仅登记真实 task、selection、task.created event，不调用 submit。若真实旧 UI 从首页只能发送才新建，则使用旧 App 正式 production RPC 准备这个非被验收的前提，不冒作 UI 创建；之后真实旧任务侧栏/打开来观察。agentTasks.snapshot 和实际当前 draft revision，agentTasks.saveDraft(taskId,{text:'M16 私有普通未发送草稿',attachments:[],goalMode:false},expectedRevision) 实际 SQLite CAS 保存。不调用 submit/send/run/继续。核 tasks、agent_tasks 原 ID/selection/profile/dir/cwd/draft_json/draft_revision、task.created 以及 agent_turns、capability_runs 0。它是合法历史 Task 记录，不是 A083 accepted/native。

### 3. 旧 Skills（仅本地纯文本）

在已登记的自己项目目录 .agents/skills/b063-old-local-note/SKILL.md 创建合法 YAML frontmatter name/description 的简单 Markdown 普通说明，不含脚本/工具或网络，留物理字节 SHA。旧真实“技能”页自动 scanManaged → managedList；依原 cap registry 确认仅精确自有条目的 source_path/scope/project_root/ID。若需持久纳管，可仅选此自建样例 setManaged(id,true) 并视原合同保留 disabled；不 adoptAll、不自动审批、不运行。新0043添加 collection_json/skill_targets，原字段与物理源应保持。旧扫描只核本轮目标签名，不操作用户/系统其它 Skill。

### 4. 真实 M16 暂停计划（原子 disabled）

旧计划页“全部计划 → 新建计划”表单有 **保存后启用** checkbox，先关闭再保存，禁止“立即运行”。旧 production schedule.save 的非验收前提字段：
- schedule={type:'daily',zone:'Asia/Singapore',time:'09:00'},grace=0,enabled=false；
- config={title:'M16 私有暂停计划',prompt:'普通本地样例，不运行',projectId,dirId,cwd:合法物理根,workspace:'directory',baseRef:null,destination:'new',boundTask:null,profileId,tier:'ask',delegation:false,notifyCompleted:false}。可省 model/effort 用合法已保存默认引用。旧实际生产仍要求 Profile available、项目/目录 valid、兼容摘要，合法 public-local provider 引用不执行模型。
- 真实 schedule.list/get 及 UI “已暂停”；核原 plan id/revision/config/compatibility/grace、enabled=0,next_due IS NULL、schedule_occurrences 和 scheduled_turn_origins 0。不能把 disabled 当已受理。

## 两真实包迁移、失败、恢复（待协调者实际执行）

1. 主 H1：真实旧 App 正常关闭后保留实际旧DB/gate/物理root及旧业务原逻辑投影和 marker SHA；所有 PID 准确。如果 WAL 尚存，用实际 SQLite只读与生产备份，不能把未合 WAL 的单文件拷贝冒备份。旧 migration=42，原 storeId、inode、gate path 精确。
2. 真旧宿主存活负例：可在自己已开真实旧App仍持 shared、禁用计划/无任务运行时，用真实新包对同一 physical userData 仅作 SMARTDD_PROBE=1 启动；新 pending migrations 必须进入原 maintenance gate，因旧持锁明确拒绝，业务与42水位不变；不会进入实际 probe suite。需要有效旧 PID 和真实返回；仅结束本轮 owned App，不误伤日常。此后正常退出旧，核对释放并启实际新。
3. 真实新迁移：仍同旧 physical userData 及 gate/store，真实新包迁移 0042–0053 至54。生产备份实际路径 backups/m10/<backup-operation>/smartdd.db，journal 在 capabilities/operations/<migration-operation>.json；核真实 backup SHA=journal.backup.sha256、存在旧42与原项目/任务/计划/Skill记录；DB op committed / file journal complete / store ready；FK clean。真实新 App 读原ID/原草稿/Skill源/schedule disabled；比较旧共同字段（新增列单独），新官方种子作为新合法数据不冒旧历史。然后真实新 App 选择既有合法官方团队/成员、编辑私有记忆且保存，再正常重开，核原旧新均真实可见、关联正确。
4. 旧客户端保护：真实新 App 正常退出后用真实旧归档二进制的 SMARTDD_PROBE=1、同原物理库，旧 planMigrations 在 recorded=54>42 提前报“数据库已执行 54 个迁移，当前版本只包含 42 个，请使用更新版本的 WillYou”，预期真实 exit1。核实际响应、无业务写/水位不变、拒旧客户端，不启动旧业务或用备份覆盖新进展；真效果以实际证据为准。
5. 独立故障 H2：另一个由 *同一真实旧包* 新建的物理旧 App 库（可复用上述前置，不复制 H1 的 gate/root，更不接触日常库）。正常关闭它后，在明确该独立自建库中声明测试专用 SQLite fault seam：原 __drizzle_migrations 对首个新 idx42 exact created_at=1796009314457 插入前故意 RAISE(ABORT,'B063-private-migration-stop')。这是独立测试失败接缝的建议，未实际注入，不改包/公共生产。不触及别的库；真实新 runMigrations 在单 transaction 做 DDL及水位INSERT，应确切触发整事务rollback。保留真实异常/初红、backup和journal backed-up、store pending（必要保护）、old42与原共同业务保持，新 first tables 未提交。正常关闭失败新实例后，只去除本轮声明的确切测试 trigger，不重写旧水位/业务/backup。原新包用同一物理 root/operation/备份 SHA 继续受管迁移；核54/committed/complete/ready、业务完整。禁止将备份覆盖现行已产生新业务数据，或拿纯 preflight 权限拒绝冒 transaction rollback。独立旧包未提供accepted/runtime的本轮仍不补 A083全部。

## 现成可复用入口和边界

- R/DEV15-A-B002-precondition/precondition-fixture.ts：真实合法 public-local offline reference（仅配置未核模型），复用参数/隔离，不复制gate，不声称旧包执行过。
- R/A2-B052-App-precondition-final/evidence/B052-App-precondition-handoff.json：当前真实 managed startup 及生产 bot-content / bot-memory-content 前提，实际物理 gate、官方模板和记忆；只复用方法、不借其数据。
- R/A2-A063-physical-owner/formal-a063-physical-owner-report.json：真实自有旧子进程 shared/独立 maintenance 拒/精确OS组安全结束/新候选原gate，非两个打包App的正常启动装配。
- 当前冻结 src/main/db/migrations.test.ts、migration-coordinator.test.ts、database-access-gate.test.ts、managed-client.test.ts、database-holder-preflight.test.ts：实际 SQLite、故障/原备份和journal恢复、真实legacy写者保护；先核原具体用例再复用。既有原 A083/B063 I：R/DEV09-A-next/formal-dev09-a-next-results.json、R/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json 等，0043/0052/0053真实schema夹具不是实际旧M16包。
- 实际 E 复用 scripts/lib/electron-harness.mjs、既有 R/DEV15-E-root/B002-final-driver.mjs、R/DEV17-E-root/B004-exact-webp-driver.mjs 的原物理 userData、后台可见/交互的身份守卫；旧新输入严格串行，准确包/PID/目标，不操作日常。

本分析没有启动旧/新 App 或注入 trigger，没有外部 provider、账号、日常文件或公共源码变更。B063 原 U/I/E/S、A083 原 I/E/S 全部保留；本分析不计任何新增整例 PASS。
