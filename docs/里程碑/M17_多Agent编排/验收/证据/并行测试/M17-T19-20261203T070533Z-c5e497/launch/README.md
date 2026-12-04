# M17-T19-LAUNCH：M17/M18共享启动 §3.9 定向技研（候选，不是产品实现）

## 冻结依据与实际层级

输入为同轮 `../input/freeze.json` 指定的 M17 T0.19 §3.9（SHA-256 e7cbb65ca64a66fbf6a876ffc48af1174cbfa85b23c327cf6c70149f1d93e91b）和 M17 R0.6/A0.18、M18 R0.1/T0.1/A0.1。关联 A03/A04/A35、B-A05/B-A06/B-A09/B-A10/B-A13（仅其中可核合同部分，未执行正式用例）。本组仅测试 Python 标准库真实 SQLite、事务、重新连接、实际 OS 进程竞争；所有 Team/Profile/Skill/Workflow、人工确认、来源身份、授权均是私有合成夹具，**不是实际权限、真人批准、真实 Agent/Worker、正式 DDL/IPC/迁移或打包 App。** 没有模型调用，没有触及产品源码／业务数据。使用普通中性的摘要任务作为目标。

与旧 M18 候选的 teamId+revision 直接 launch() 不同，本次持久准备账使用稳定 TeamID、完整选中团队执行配置及实际引用摘要、精确 workflow revision 与 BotRevision、可信来源+clientRequestId、宿主签发 prepareId。执行配置以成员/角色/默认候选/实际引用 Profile/Skill 和项目、节点绑定等为范围，规范化排序，不混入纯展示字段与无引用的其他 Team。每次入口同一 BEGIN IMMEDIATE 写事务；准备不建 Run；接受一次提交准备终态、Run、初始事件及 admission_stub。这个空白派发标记只证明候选中提交后才有可领取对象，不证明任何真实派发。单库事务串行与 SQLite 唯一约束实证，不保证生产多存储引用的同步。终态和准备身份字段由触发器限制；host 依上下文查来源，而非读取意图自述的来源，当前演员/ACL/确认表为 fixture。旧键拒绝回执不复活，换键须在核原回执后由调用方决定，宿主不跨不同意图键内容去重。

## 实际结果

- 初版 24/24（initial-v1/ 保存当时脚本和结果）；增加 BotRevision、选择默认/显式候选、私有 DB 路径约束后。
- 当前脚本两轮独立、各新建 26 个不同 DB，26/26 ×2，均正常退出。每个 DB 做 integrity_check=ok、foreign_key_check=0；候选 Run/initial_event/admission_stub 数均一致。
- 三组竞争（L09/10/11）各由两个真实 OS 子进程执行，先接入者明确获得 BEGIN IMMEDIATE，第二实际尝试遇到 SQLITE_BUSY 并等待，父进程才放开第一提交；两个 exit 0、返回同一终态收据。故意控制两种互斥先后，不是随机碰运气。
- 两轮完整结果比较，仅对 92 个随机 fresh ID（保留相等关系）及真实进程 PID 规范化；其他所有数据逐值一致，见 repeatability.json。独立 replay.sh 从新目录再运行两轮26/26并比对；早期重放版本及日志另保留在 replay-initial/，当前版在本组独立 lease 子目录内重放。
- 统一时钟用独立 fixture 表 tick/reliable/highwater。7 个独立 DB 每次仅由一个入口触发时限到期，除明确 cleanup 外后台清理均无，避免一个列表扫描已经终结其他项造成伪覆盖。回拨、时间不可核实则不接受且待核；已落账终态跨重开不可复活。10 tick 只是固定实验常量，不是现实时间或产品 TTL；不证明实际跨 reboot/系统时钟可靠性、高水位物理时钟策略或清理回执长期保留选择。

| 候选判据 | 实测范围 | 关联 |
| --- | --- | --- |
| L01 | 持久 prepare，重复同键同输入，异输入冲突，无 Run/标记；需确认状态保持；错误摘要确认拒绝，正确确认重放一次，接受后 stub 领取一次 | A04 / B-A13 |
| L02 | 错 prepare/key/digest、跨来源、虚构来源、意图夹带 origin；不污染正确记录、不占别人键 | A04 / B-A09/13 |
| L03 | 明确拒绝保留唯一无 Run 收据，重放与后续撤回不改终态 | A04 / B-A13 |
| L04 | 选中 Profile 执行变更，原 prepare 重放不更新摘要，accept 拒绝；核拒绝后换新 key/prepareId，唯一 Run；接受后再改目录不变 | A03/04 / B-A06/09/13 |
| L05 | 未用成员 Profile 漂移也阻塞；新预检可记录未用成员不可用，不误替代必要能力 | A03 / B-A09 |
| L06 | 未用成员启用状态、团队成员关联 Skill、实际项目 Skill 变更分别阻塞 | A03 / B-A09 |
| L07 | 纯展示字段、成员顺序、无关联 Team Profile 执行变化不触发漂移 | A03 / B-A09 |
| L08 | prepare 后撤实际夹具授权；必要能力不可用，明确拒绝；恢复不复活旧拒绝 | A03/04 / B-A09 |
| L09 | 真实双 accept OS 进程及实际 SQLite 争用，唯一接受/Run/出队标记 | A04 / B-A13 |
| L10 | 真实双进程 withdraw 先提交、accept 返回同拒绝，核无 Run 后第二键仅1 Run | A04 / B-A13 |
| L11 | 真实双进程 accept 先提交、withdraw 返回原 accepted，不能替换请求 | A04 / B-A13 |
| L12 | 注入提交前回滚无 Run/Event/标记；提交后响应丢失，原键真实 DB 重开读取唯一 accepted | A04 / B-A13 |
| L13 | 注入撤回后响应丢失；未知不能换键，重开核拒绝后再换键 | A04 / B-A13 |
| L14–20 | 独立 DB 的 accept、同键 prepare 重放、getReceipt、history、pending、withdraw、cleanup 各自触发到期；重开/回拨终态与原因不变 | A04 / B-A13 |
| L21 | 无法核时、回拨，不接受或标作继续；确定到期再终结 | A04 / B-A13 |
| L22 | 手工、BotA、BotB 同字面 requestId 实际为不同来源账；无 Run 的 pending/rejected/accepted 重开均正确可发现；接受后唯一 Run 关联；无权来源读取阻塞 | A04/A35 / B-A05/10/13 |
| L23 | 即使已过期，错摘要/同键异意图、跨来源、无权查询也不能篡改合法记录；核权读取终结 | A04 / B-A09/13 |
| L24 | 相同意图摘要不同独立请求键分别接受，区分宿主按键幂等与调用方安全替换 | A04 / B-A13 |
| L25 | BotRevision/Binding 必须匹配，旧 prepared 版本失效，显式新 rev 启动；已接受原 rev 不被重写 | A35 / B-A06/09/13 |
| L26 | 默认选择解析、修改默认、新显式选择覆盖、非候选选择阻塞 | A03 / B-A05/09 |

## 可复用候选入口（只用于同一私有实验域）

从私有当前目录 import（如协调者脚本）：
```python
from launch_probe import Host, seed, BOT_A, intent_for, accept
path = "/private/tmp/<本轮隔离根>/coordinator/bot-bridge.sqlite"
seed(path)  # 新建测试DB，不可复用用户数据库
h = Host(path)
intent = intent_for(BOT_A, goal="经宿主核对的结构化普通建议")
p = h.prepare(BOT_A, "unique-test-key", intent)
if p["state"] == "prepared":
    a = accept(h, p, BOT_A)
    assert a["state"] == "accepted"
    assert h.receipt(BOT_A, "unique-test-key") == a
```
`intent_for` 默认固定合成 Workflow normal/rev1、Team team-a、project ordinary、BotRevision1、role reviewer/m1、node-method。仅由测试宿主确定来源和绑定；把真实模型返回的普通结构化建议作为已核目标输入，不能冒充生产 Bot 选择、认证或许可，成功也只代表 candidate Run。测试者必须先核对建议合法、来源绑定正确，不能让模型直接设置身份、关键权限或数据库路径。脚本仅接受该轮私有 lease 根 .sqlite 文件（排除冻结 input），不得用于生产数据库。绝不在未知响应时换新 key；正确查询原 receipt，`retry_gate` 仅在受控宿主真实返回的 receipt 上判断，**不是授权验证函数**。

独立复验当前 private launch 目录运行 `./replay.sh`（归档副本先拷贝到新隔离 /private/tmp/.../launch 下），两轮新子目录自动移除；早期脚本版本仅为历史留证。

## 尚未验证

正式 M17/M18 DDL、实际 IPC/可信真人身份、真实授权/模型/Skill 内容投影、多存储与外部引用的一致同步、真实 Worker/AgentRun/审批/关卡、任意系统崩溃时 DB durability、实际时钟来源与 reboot/回拨策略、真实 App 关闭/重开/历史投影和导航、运行中的二次计划/确认另属正式判据。当前实验只证明可实现的单机单DB候选合同中的具体观察；**不计 A03/A04/A35 或 M18正式用例通过，正式0**。
