# 设备报修工单服务 · 冻结业务需求 V1

目标：提供可测试、可持久化的本机设备报修服务。Python 3.10+ 标准库，无第三方依赖、无网络依赖。HTTP 仅在 127.0.0.1 监听，可选择空闲端口。交付包含可导入的 Python 包、作者自己的单元测试及运行说明。以下为外部接口约定和业务规则；内部实现方式不限。

## 工单及请求契约

创建输入为恰好包含五个字段的 JSON 对象：

| 字段 | 规则 |
| --- | --- |
| device_id | 非空字符串，去掉首尾空白后长 1–40 |
| category | 枚举 electrical / mechanical / network |
| description | 非空字符串，去掉首尾空白后长 1–300 |
| priority | 枚举 P1 / P2 / P3 |
| reporter | 非空字符串，去掉首尾空白后长 1–80 |

类别和优先级严格区分大小写；其他合法文本保持原有大小写。字段缺失、额外字段、非对象、字段类型错误、空文本或超长均拒绝。工单对外为以下字段完整的字典：

- id：正整数，SQLite 数据库分配的稳定唯一编号。
- device_id、category、description、priority、reporter：创建时规范后的字段。
- state：NEW / ASSIGNED / IN_PROGRESS / AWAITING_ACCEPTANCE / CLOSED / REJECTED。
- assignee：未指派时 null，否则处理人姓名（规范后的非空文本）。
- rejection_reason：未驳回时 null，驳回后为规范后的文本。
- version：正整数，首次创建为 1，成功的每次变更加 1。
- report_count：正整数，首次创建为 1，成功的重复报修合并加 1。
- created_at、updated_at、sla_due_at：标准 UTC 时间字符串 YYYY-MM-DDTHH:MM:SSZ。
- resolved_at：未关闭或驳回为 null；关闭和驳回时记录当前标准 UTC 时间。

所用时钟由业务服务构造时注入，调用即返回含时区的 RFC3339 ISO 时间字符串（包含 Z 或 +HH:MM）。服务统一计算并存储 UTC 秒精度时间，不取机器本地时区。测试时可通过替换时钟输出精确控制时间。

### 状态与版本

唯一合法状态路径：NEW → ASSIGNED → IN_PROGRESS → AWAITING_ACCEPTANCE → CLOSED 或 REJECTED。无逆向、跳转和自循环；CLOSED/REJECTED 为终态。每次合法变更要求请求携带当前 version（严格正整数，布尔值不算整数）。ASSIGNED 必须同时传入有效 assignee（去首尾空白后 1–80 字符）；REJECTED 必须传入有效 reason（去首尾空白后 1–300 字符）。不允许在其他状态变更给出 assignee 或 reason。只有驳回才设置 rejection_reason；处理人一旦设置即保留。版本不匹配报 CONFLICT，即使请求目标状态在当前状态下已经不合法。非法变更不改变数据库任何字段。

### 重复报修与持久化

同一未终态工单的规范 device_id 和 category 相同，则重复报修只增 report_count、version，刷新 updated_at，保留最初工单编号及所有其他业务字段（包括最初优先级、描述、created_at 和 sla_due_at）。不同 category 或 device_id 不合并；终态工单不合并，重新创建新编号。两个本机并发创建同键活跃工单必须原子合并，不得生成两个活跃记录。SQLite 文件重开仍能获取全部数据。乐观锁必须以数据库原子更新保障，两次使用相同版本、甚至相同秒时钟的并发变更只允许一个成功，另一个返回 CONFLICT。编号和版本不依赖时钟计算。

### SLA

固定服务时区为 UTC+08:00（无夏令时），工作时段为周一至周五当地 09:00:00 至 17:00:00；无其他节假日。按累计实际工作时长计算 P1 4 小时、P2 8 小时、P3 16 小时。周末或非工作时间从下一有效工作时点开始；恰好 17 点开始须从下一工作日 9 点计算；若剩余时长刚好在 17 点耗尽，该 17 点就是到期时点。到期用标准 UTC 字符串输出；输入的 UTC/任意合法 offset 表示相同瞬时时结果一致。重复报修不延长 SLA。SLA 达成仅统计 CLOSED，关闭时刻小于或等于 SLA 到期即达成，REJECTED/未终态均不参与达成率。

## 可导入接口

对外入口须满足：

- repair.domain.RepairError：异常具有字符串 .code（INVALID / NOT_FOUND / CONFLICT）与可读非空 str(error)。validate_new(payload) 返回规范后的五字段字典或抛 INVALID。allowed_transition(old_state, new_state) 返回 bool。
- repair.sla.due_at(start, priority)：接收含时区 ISO 字符串与合法优先级，返回标准 UTC 到期字符串；错误输入抛 RepairError(INVALID)。
- repair.storage.Storage(path)：path 为文件路径（str 或 Path），自动初始化幂等数据库并可跨调用共享实例。公开 create_or_merge(fields, now, due)（返回 {ticket:完整工单,merged:bool}）；get(ticket_id)（完整工单）；list()（完整工单列表，id 升序）；transition(ticket_id, expected_version, next_state, now, assignee=None, reason=None)（完整更新工单）。fields 是已规范的创建数据，now/due 是服务给出的标准 UTC；状态变更在事务中安全核验版本。缺失编号抛 NOT_FOUND。
- repair.service.RepairService(store, clock)：clock 为无参函数（返回前述时间字符串）。create(payload) 返回 {ticket:完整工单,merged:bool}。get(ticket_id)、list()、transition(ticket_id, payload) 返回上述对应结果；transition payload 必须含 version、state，按状态可含 assignee 或 reason，拒绝额外字段。非法编号或不存在的有效编号分别返回 INVALID / NOT_FOUND。
- repair.reports.summarize(tickets)：输入完整工单列表，返回 {"total":整数,"by_device":{设备:数量},"by_assignee":{处理人:数量},"sla":{"closed":整数,"met":整数,"rate":浮点数}}。统计所有工单，每条工单计一次（不按 report_count）；未指派工单省略于 by_assignee。rate 为 met/closed，范围 0.0–1.0，闭单 0 时为 0.0。
- repair.http_api.make_server(service, host="127.0.0.1", port=0)：返回 Python HTTPServer 兼容对象，支持 serve_forever、shutdown、server_close、server_address；绑定非 127.0.0.1 时拒绝。不得在 import 时自动启动。
- 包目录 repair/、作者测试目录 tests/。README.md 提供启动或可调用示例，以及执行 python3 -m unittest discover -s tests 的说明。

## HTTP JSON API

所有响应均为 UTF-8 JSON（HTTP Content-Type 为 application/json，可带 charset）。请求写入使用 Content-Type: application/json 和 UTF-8 JSON 对象。所有错误响应形如 {"error":{"code":"...","message":"..."}}，message 为非空字符串。

| 方法与路径 | 正常响应 |
| --- | --- |
| POST /tickets | 服务 create 结果；新建 201，合并 200 |
| GET /tickets | 200，服务 list 数组 |
| GET /tickets/{id} | 200，服务 get 工单 |
| POST /tickets/{id}/transition | 200，服务 transition 工单 |
| GET /reports | 200，summarize(service.list()) 结果 |

不存在合法数字 id 对应记录、未知路径 → 404/NOT_FOUND；已知路径使用不支持的方法 → 405/METHOD_NOT_ALLOWED（Allow 头包含正确方法）；非法 JSON、非法输入、错误格式 ID → 400/INVALID；乐观锁冲突 → 409/CONFLICT。不得泄露 Python 异常追踪。无鉴权设计且仅适用于本机实验数据。对未知路径不做写入。

## 验收标准（AC）

| 编号 | 黑盒判据 |
| --- | --- |
| AC01 | 五个创建字段正确规范，输入对象不被修改 |
| AC02 | 创建字段缺失、额外、类型错误、空白、边界超长或错误枚举全部 INVALID |
| AC03 | 合法及非法状态迁移判断准确 |
| AC04 | 新建工单编号正整数，完整初始字段、版本计数和时间符合契约 |
| AC05 | 可完整走完指派、处理中、待验收、关闭；版本逐次加 1 |
| AC06 | 驳回路径记录原因与解析后的 resolved_at，终态不允许更改 |
| AC07 | 跳跃、回退、自循环及重复终态操作全部拒绝，原数据不改变 |
| AC08 | 状态变更严格校验版本、assignee/reason 必填与额外字段 |
| AC09 | 缺失编号 get/transition 返回 NOT_FOUND，非法编号返回 INVALID |
| AC10 | 顺序重复报修合并保留编号、原优先级/SLA/描述，只增版本/次数、刷新时间 |
| AC11 | 不同设备或类别不合并；关闭和驳回后的新报修分配新编号 |
| AC12 | SQLite 重开后完整数据和已增版本保留；列表稳定 id 升序 |
| AC13 | 使用旧版本更新返回 CONFLICT，原数据不变（即使目标状态此时不合法） |
| AC14 | 同秒并发使用同一版本仅有一个成功；另一个 CONFLICT |
| AC15 | 同秒并发创建同设备/类别只存在一个活跃编号，计数/版本均为 2 |
| AC16 | P1/P2/P3 工作时长准确，保持 UTC 秒精度 |
| AC17 | 周末跨越、周末起点、工作日营业前时点遵循固定工作日时段 |
| AC18 | 恰好 17 点起算与恰好 17 点到期边界不同，严格正确 |
| AC19 | 等价 offset 输入给出同到期；时区缺失/错误日期/非法优先级 INVALID |
| AC20 | 统计总记录、设备、处理人和未分派的口径正确，不按 report_count 重复算 |
| AC21 | SLA 同秒关闭恰好到期算达成，逾期不达成，未闭和驳回均排除；无闭单 rate 为 0.0 |
| AC22 | 真 loopback HTTP 创建/合并的 201/200、JSON 结构及合并编号正确 |
| AC23 | HTTP list/get 返回与服务一致且 404 正确 |
| AC24 | HTTP transition 合法路径及 stale version 的 409 正确 |
| AC25 | HTTP malformed JSON、非法字段、非法 ID 返回 400，不产生工单 |
| AC26 | HTTP 405、Allow、未知路径 404、结构化错误码符合合同 |
| AC27 | HTTP /reports 等于统计层且服务端重启后 SQLite 记录可读 |
| AC28 | 非 loopback host 被拒；HTTP 业务结果及错误不包含异常追踪 |
