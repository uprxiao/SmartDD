# M17 当前版本用例与实际软件验收

2026-12-09，macOS 26.6.1 arm64，`feature/0.1.8`，Git `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加[本轮源码覆盖](A041/package-source-delta.sha256)。正式状态见[联合执行账](../../../执行与缺陷记录.md#m17-正式-a20108-条)。

## A041 冻结配方与覆盖回执

- 旧实现接受了两份已获得独立覆盖 PASS 的当前用例。第一份沿用用例 ID 但改了预期，第二份没有可供宿主核对的结构化用例。两份均错误签发运行意图，原执行环境最终未能进入嵌套系统隔离。保留[错预期原红](A041/v2-wrong-expectation-old-red.json)、[缺用例原红](A041/missing-block-old-red.json)及[原始执行断言](A041/old-binding-red.vitest.json)。
- 独立软件执行现在核对本次实际领取的 `test-cases` 精确版本、独立覆盖回执与冻结配方的用例 ID、参数、输入，以及退出码和输出预期。启动与原报告保留用例版本、正文摘要和覆盖回执。缺覆盖、错预期、嵌在其他 Markdown 代码示例里的块均无法发行。负向测试第一次受预设外层沙箱影响，原作者前置未启动；随后在支持原 macOS 隔离的同一私有夹具完成原作者实跑及两条 QA 负向。确认两份用例均未产生新运行意图或回执。[前置受阻](A041/actual-reviewed-negative-managed.json) · [最终复验](A041/actual-reviewed-negative.json) · [错预期原件](A041/v2-wrong-expectation-actual.json) · [缺用例原件](A041/missing-block-actual.json)
- 隔离夹具提供正式 Work 受理、受控角色和审核事实。合法对照对真实 Git V2 调用实际独立软件宿主。固定 Node `v26.5.0` 在 macOS Seatbelt 中执行两条用例，实际退出均为 `0`；按参数路径得 `due_count=3`，按标准输入得 `due_count=2`。系统拒绝修改只读快照、拒绝读取原工作树，允许私有 scratch 写入，原 Git 树未变。启动及终态报告的用例摘要、独立回执一致。[实测原收据及报告](A041/live-software-role-gates.json) · [执行断言](A041/actual-reviewed-gates.json)

## 正式接线的前置

- 实包内 Electron 在普通 Node 模式中报告 `v24.19.0` 且启用 Node 权限。在现行窄 Seatbelt 策略下，同一可执行文件以 `133` 退出，未返回可核的权限探测结果。[普通进程回执](A041/packaged-node.txt) · [隔离进程退出记录](A041/seatbelt-node.exit)
- 当前产品尚需在原受理流程以可信 Node 运行资源和实际角色资格核发软件配方，并取得真实 Git 候选写入资格。保留受控实测与正式环境的边界，A041 仍为阻塞。[受理链审计](A041/production-admission-audit.md)

## A073 方法包跨会话复验

逐份复核旧真实 Work 的八条官方方法全文读取记录，与当前方法包原字节摘要相同。拆解原回合、同一原生 ID 重开、缺投影与冻结原件重建，以及换绑定后的拒绝证据。后续仍缺在当前同授权隔离 Profile 上跑完原链，A073 保持部分通过。[逐步对账](A073/README.md)

## A102 旧版失败与当前交付阻断

在上一可验证实包用真实 UI 展开原 V1 FAIL 收据，确认其旧版目标和原独立评审成员。当前 V2 在产品证据复核中显示「实际适用事实待核」，QA 尚未派发，交付受阻，原 Git 和业务表保持同一状态。在受控 I 的「适用，未执行」投影之外，本次证实实包遇到无法再核的事实会保持阻塞。完整专业复审正向仍缺，A102 保持部分通过。[隔离 App 原件](A102/actual-app.json) · [原预期失败](A102/retained-facts-driver-assumption.json)

当前新包重复同一步骤，原 V1 失败和当前 V2 阻塞均重现，QA 未派发。应用正常退出，十一张业务表、原文件和 Git SHA 与上一轮一致。[当前包复验](A102/当前包/actual-app.json)

## A103 撤回已登记项目目录

经真实 `ProjectService.updateDir` 把原登记改到另一个物理目录。新旧目录的 Git 提交、树和源文件一致，原目录一直保留。原受管任务的上下文、文件读和产物提交均被宿主拒绝，新增读取收据、写入或产物为零。另一独立 Work 仍成功读取自己的材料，并在它的私有范围提交成果，磁盘摘要等于原收据。宿主内部可核对是原 Work 作用域变化，对调用者仍显示通用格式错误。[拒绝原因原件](A103/registered-directory-revocation-diagnostic.json) 原三个驱动的实际 OS 权限和打包界面证据仍有缺项，A103 保持部分通过。[本机宿主原件](A103/registered-directory-revocation.json) · [执行断言](A103/first-pass.vitest.json)

## 定向回归

主进程与前端类型检查通过。定向回归 143 条通过、0 失败、11 条跳过，含用例版本、重复字段、不成立的 Markdown 围栏和旧行为兼容。[回归结果](A041/regression.json) · [类型检查](A041/typecheck.json)

本轮测试包核对了 747 个编译条目，仅主进程产出有变化。新包六项原生冒烟通过，实际隔离 App 打开 Bots 并正常退出，无 SQLite 旁文件。构建曾因外层沙箱无法挂载、复制资源的签名验证失败而中断，最终用脚本从已校验的只读安装盘准备资源并完成原流程。[构建记录](A041/package-build-attempts.json) · [新包标识](A041/package-verification.json) · [实包冒烟](A041/actual-boot.json)
