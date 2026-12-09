# DEV51：M17-A016 不明原请求只核原键、已拒后才发新键（2026-12-08）

按 M17 优先业务组与原 F4 U/I/E 合同。沿 [DEV08 U/I 原四步](../M17-M18_DEV08_20261208/DEV08-A-formal/formal-dev08-a-results.md) 的配置漂移/修复、原已拒无Run才新预检、真正受控丢撤回响应/原键、已接受唯一 Run；[DEV23 真包原历史及同键恢复](../M17-M18_DEV23_20261208/DEV23-E-history-A-ready/formal-adjudication-and-p0.json) 已证 E 的明确拒绝后新预检、原 accepted Run。原原生资格不为构造正向预检冒充，也不实际启动新 Work。

新 [独立受控历史 fixture](fixture/fixture-result.json) 真实生产 SQLite/Work，原两 prepared A/D（有效期测试前置专用）、原 B accepted controlled、其它各独立原历史；0 真实 native、provider/secret=0。保留 DEV46 原物理证据，使用新独立根、同 [DEV49 已核包](../M17-M18_DEV49_20261208/build/packaged-hashes.json)，无生产源变化，不重建。

- 实际 A 独立写锁 [脚本](fixture/independent-writer-lock.py) 只对本次私有数据库做 BEGIN IMMEDIATE／ROLLBACK、0 mutation，保持原事务不可同时写；真实 UI 点撤回，原真实错误 `database is locked`，无终结收据，**界面自身**在原调用前持久原键；停留“原请求结果待核，不生成新键”，新预检/接受/再撤回控件均不出现。在锁释放后真实原键仍 prepared、无 Run、无新请求。
- 真 App 正常退出重开同物理库，实际仍原 pending key；点击「查询原收据」原 prepared 收据，只有实际返回后清除待核标记，原键/原准备不变，不能换新键。
- 随后在已明确查询原 prepared 后，真实原撤回，唯一 rejected/withdrawn 无 Run；按原拒绝收据真实点击重新预检、唯一新的 clientRequestId、原旧 receipt 不变、新 input 精确 previousRejectedReceiptId。实际当前独立原生资格不可核导致新 preflight-blocked/0Run，从未点确认启动。这正是原换键守卫，不以新预检硬通过作额外判据。
- 原 B 当前恢复为同原 accepted receipt/唯一原 WorkRun，不继续/不重新派发。
- 独立 D 第二受控锁／真实 renderer reload，实际旧 context 切换发生在锁自动释放后，原 host 仍 prepared；页面自身原键跨 reload 保留，并通过真实「查询原收据」核同一原 prepared、无新键。**未证明实际 E aftercommit 响应丢失**；原已提交后丢响应的真实受控 I 已单独完成，不重复造新故障。实际原事件时间和未证事实均保留。

[实际五步报告](actual/result.json) 全绿（第五步通过的是原键观察及查询，`actualLost=false` 非 aftercommit 证明）；两个原 App 正常 exit0，renderer error0，两只读事务锁进程 exit0，每次 mutations=0。独立 [同物理关闭后只读核](actual/final-readonly-adjudication.json) 原 7 prep→仅一个合法新 prep，1 原受理 controlled Run、0新 Task/Run/attempt/native/provider/secret，D 原 prepared，A 原旧/新两个拒收据精确同关联。

**原 A016 U/I/E 全合同闭合。** 原 U/I 真实配置修复、实际控制后提交丢回执、原终结／同键冲突、原 accepted 恢复承担相应判据；本轮真 App 在真实未获终结的错误/重载前置下保留原键、阻止新键、实际按原键查询；明确终结无 Run 后才准新键，accepted 仍原 Run。独立按原合同复核：没有要求每个 F4 控制断点在 E 重复或必须物理供应商/成功启动。aftercommit lost 仍只在原 I，当前 E 未证，在此清晰分层。不得外推 B024 草案真实系统确认或原 native 停止。更新[唯一执行账](../../执行与缺陷记录.md#a20-正式联合执行账)，新增一条完整合同。[清单](manifest.json)。
