# DEV49：M17-A022 原计划历史界面缺陷、同源修复及实际复验（2026-12-08）

按用户最新 M17 优先、业务分组闭合原用例。原 A022 F4 合同保持；不引入独立编排 UI、额外角色、授权、运行入口或改变原动态计划规则。原 [DEV08 U/I 四步](../M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.md#M17-A022) 已保留，当前受控本地 fixture 对同一原四节点的版本与拒收据再核，真实 App 仅补其 E。历史查看读取 Host 既有受限接口，不以当前版本或模拟 UI 原件替代。

## 原红与诊断

- [首个仅私有 fixture 尾红](initial-fixture-failure/fixture-output.txt)：原业务断言执行到保存报告，缺 `statSync` import；原库未覆盖，新空根做同判据 [fixture](old-fixture/fixture-vitest.json) 1/1。
- [旧 DEV47 真包](old-actual/result.json)：实际同 Work 已保存五计划版本、三拒绝、当前四节点，原历史只读 Host IPC、实际 Y/Z 任务及 X/K 原文档三个步骤绿；**页面没有原计划历史入口**，只能用只读 IPC 核原数据。原当前图预期使用 reserve 前 Z=Pending 的 oracle，实际 Z 已原 reserve=claimed（唯一 prepared、无 child），保留原红；原另一未启动的物理前置同样查得 claimed，绝不是 App 产生新发。
- 旧退出等待未证 normal exit：受控前置两条合成 X/K M14 delegation 仍为 running、实际原 native 行已 terminal，代码显示可能触发原系统退出确认；无实际 prompt 证据，不武断产品退出缺陷。仅原 PID/端口 [只读释放](old-actual/resource-readonly.json)，原 WAL/SHM 私有保全。新前置只在 exact synthetic child 闭合后补两条受控终结关系，不伪造实际供应商或真实 parent delivery；真实业务的 original native 等另验。
- [新增页面红](red-ui/vitest.json) 原「计划历史」按钮缺失，未改变原判据。

## 修正与冻结

[源码／原型／页面测试精确差异](exact-delta.patch)：四个页签不变，计划默认保留当前状态；新增「计划历史」只读入口，按 Work 和原修订ID获取既有 `botPlans.history/get`，精确显示原封存/拒绝合同、原诊断、摘要、依赖、原提交；历史不显示当前可变节点结果，不提供重启、继续、预检、改稿或权限操作。错误/不匹配时不以当前代替。共享 B0.12 原型对应入口仅展示已有合成修订，不冒真实结果，不改变产品范围。

[同页面 30 项实际单测](green-ui/vitest.json) 0失败，[关联原型 46 项](prototype/output.txt) 0失败；[原型构建](prototype/build-output.txt) 和两层 TypeScript 均 exit0。新私有 [macOS arm64 包](build/packaged-hashes.json) 六原生 smoke 通过，343 生产 staged/源/实际构建路径精确一致；仅 renderer/test 变更，actual main host 与 DEV47 完全相同。原型独立源哈希另存。

## 新包实际五步

[新受控私有前置](final-fixture/fixture-result.json) 使用真实生产 Plan/Work/Artifact/Evidence/M14 SQLite 行、精确合成独立文档、自验及原拒收据；明确无真实 native 执行/资格、provider/secret=0。受控 X/K 原 terminal 和 Y 原未核键，Z 的 reserve 前与后节点状态分列，不将准备当执行。两 X/K 原文档本地确定性验收 PASS；真实 App 因非真实原生收尾资格不把它们追认为正式 native PASS。

[五步真 App](final-actual/result.json)、[独立退出后同物理库核验](final-actual/final-readonly-adjudication.json)：真实点击同 Work 的五个历史版本，原 V1、三拒 V2–V4、当前 V5 各自准确只读原诊断、原 JSON、依赖、当前/历史无混写；原 Y 同键待核、唯一 Z prepared/无 child、独立 X/K 原封存 MD bytes/digest 保持；真 App 原质量面板 Y BLOCKED，X/K WAITING（原真实运行/收尾未核），不能交付。两个独立进程各正常退出0，0 renderer error；重开同物理库、五版本、全部原节点和原未知键不变。0新增 Task/Run/attempt/plan/prep、实际 native=0、provider=0、secret=0，完整截图及实际原结果保留。

此批 E 子步骤全绿。[清单](manifest.json)。无 DB/HOME、凭据及任何真实业务上传。

## 原 A022 整例判定（协调者与独立复核）

按原 A2.0 A022 的 U/I/E 四步与明确 F4 受控异常前置，结论为**整条通过**。1）实际 PlanService 省已受理 X、改原未知 Y 均 issued-node-frozen；2）改未发 Z 不写原因 plan-reason，同原已确认 requirement id/digest 保 X/Y/K 后合法 V5 封存，原 I 下 X/K 确定性门 PASS、Y 不重发、Z 仅新预占；3）真实打包 App 逐项五版本，原 V2 实际展开原 JSON，V2–V4 的全部原 JSON/诊断分别从实际 Host 核，回同当前；4）真实 App 原 Y 同键待核、Z prepared 无 child、独立 X/K 原 ref/digest/内容保留，重启同物理原件且无新发行。F4 允许明确受控原态，A022 没有额外要求物理真实 native 或 S；E 的 X/K WAITING（原真实运行/收尾未核）与 Y BLOCKED 保留，不冒当前供应商或原生质量 PASS。Z 原未发无旧下游产物，此例不外推 A040/A085 等已有下游证据过期或其它真实 native 的专项结果。旧中间账保留于原报告。更新[唯一执行账](../../执行与缺陷记录.md#a20-正式联合执行账)，新增一条原合同通过。
