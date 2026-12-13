# 原作者工作副本与角色撤权复验

隔离源码来自 `feature/0.1.8` 的 `8acea80a7f27a85499dd20c9b18f88c815c0c067` 及本轮改动。新包 ASAR `fc3afd9ecbf21435de05c009da9ae22712461731afc9bd8c6829d7b3410cb2a1`，通过打包自检、实际启动及正常闭库。

## M17-A027／A038

实际 Git 复现了准备完成后加入改动、提交仍一致的情况。修复后，重读原准备收据时拒绝已有跟踪文件的变化，临发行出现未跟踪文件也会被拒。宿主保留测试改动和预算预留，恢复干净时复用原收据，只签发一次。定向回归 78 项通过，另按固定 Xcode Git 执行发行的完整 I 分支。实际软件作者、独立审核及前后票同场仍待。[原红测](GIT-CHECKOUT/attempt-001/red.txt) · [基线与结果](GIT-CHECKOUT/attempt-001/result.json) · [实包启动及构建记录](GIT-CHECKOUT/attempt-001/cleanup.json)

## M17-A025／A030

在前一冻结基线复跑角色、Profile、团队与审核的 25 项测试，并独立比对原真实系统与打包页面证据的适用范围。正式角色的联合撤权和恢复场景仍待。[证据范围](ROLE-REVOCATION/attempt-001/coverage.md) · [当批结果](ROLE-REVOCATION/attempt-001/result.json)

本轮记录上述原用例的局部证据，整条状态见执行账。
