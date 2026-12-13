# A049 正式用例复验通过与 A028 软件补证红测
- A049 原 I/S 全部通过。实际负责人派发同一项目、同一 Work 内两张无依赖的获准软件票。两位作者使用同一 Codex Profile 和模型，各命中一个实际原生回合、一个领取额度、一个不同的物理 Git 工作树。活动回合重叠 226.687 秒。乙完成并释放后，甲在原 PID 和原回合继续，之后独立完成并释放。闭库复核每人唯一真实 Git 提交、冻结自验报告的原件、对应候选 SHA 和规定文件范围。原项目主工作树保持在原基线。 [正式闭库证据](A049-formal-author-parallel-proof.json) · [本轮签名包](fixed-package-verification.json) · [正式资格](fixed-package-qualification.json) · [原 Work 受理](formal-two-author-receipt.json)
- 末尾负责人业务通知在两位作者终态后自然收尾。App 正常退出请求已关闭数据库和剩余原生子进程，但主进程超时，经精确 PID 清理。随后独立核进程已停、端口无监听、SQLite 完整且无边车。App 收尾异常单列，A049 独立作者释放证据均早于清理。上一轮甲实际完成而乙未派发的诊断继续保留。 [本轮闭库证据](A049-formal-author-parallel-proof.json) · [上一轮现场](../M17-IES161-20261212T035232Z-account-wire-IEFQEX/README.md)
- A028 在私有 Git 与 SQLite 运行受控 I 测试。登记命令完成真实 `update-ref` 后中断，恢复沿原 Git 意图只补一条已登记事实。原候选工作树 HEAD、父提交、树、文件及全部 refs 保持，结构化成果仍为零。正式工作控制入口拒绝原 Task 的软件补证，旧派发、结果和 Git 状态均未改变。独立新根同样复现业务断言失败。 [执行记录](A028-software-missing-output-I.json) · [受控夹具](A028-controlled-fixture.patch)
- A028 此轮只覆盖已物理登记但在结构化成果落库前中断的本机情形。原生 command 和当前授权前置沿用受控夹具，完全未提交 Git 登记、后续复核及实包验收仍待核。
- A028 续核旧 Git 登记的只读证据。仅精确原回合、原 SHA 和原工作副本可复算同一回执，错配均拒绝。正式补证仍无放行。 [旧回执只读复验](A028-retained-git-proof-I.json)
