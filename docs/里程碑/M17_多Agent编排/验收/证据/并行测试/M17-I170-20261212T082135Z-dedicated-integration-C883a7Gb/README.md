# M17 有序 Git 任务的专属集成基线

实际 Git 和 SQLite 红测确认前票经审核通过并在同一 Work 专属工作树快进后，成果可正常封存。原注册项目 HEAD、索引和文件均一致。后票已登记准确前置版本，仍因原项目旧 HEAD 被拒，新增派发意图和子任务均为零。另一独立控制组在注册项目快进后得到一次准确派发意图，确认了校验取值来源。

本轮两条定向测试一红一绿，A021、A038 保留部分状态。后续核生产专属集成收据及后票领取、工作树与原生发行。

[实际结果](GIT-DEPENDENCY/attempt-001/result.json) · [原失败日志](GIT-DEPENDENCY/attempt-001/vitest-result.txt) · [复现夹具](GIT-DEPENDENCY/attempt-001/integration-dispatch-fixture.patch) · [证据清单](GIT-DEPENDENCY/attempt-001/manifest.json)

## 当前签名包复验

相同原 Git 与 SQLite 试验在 `6242e985…` 冻结源码复跑，专属 Work 的后续票据继续因旧基线被拒，注册 HEAD 对照通过。当前仍缺产品修复和同一正式 Work 的后票真实领取。 [独立复验结果](GIT-DEPENDENCY/attempt-002/audit-result.json)

跨 M14 的原生前置和实际工作副本已补验。软件预检独立拒绝正式集成角色，专属集成后仍按注册主分支拒绝；真实 M14 在注册主分支更新的控制组建立唯一副本，错 Work、旧成果、物理副本替换及原撤回均拒。正式专属集成正向仍待生产入口。 [跨 M14 回归](GIT-DEPENDENCY/attempt-003/result.json)
