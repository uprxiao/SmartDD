# M17-A033 / A041 私有补验

在 WillYou 源码 Git 提交 `8acea80a7f27a85499dd20c9b18f88c815c0c067` 上，将实际 Python 进程的输出、退出码及运行前后核对的候选版本送给生产 `assessSoftwareTestObservation`。主用例是 D22 原合成 invoice Git 候选 `f89125a50c3275c640cd0ddf1cf63785a0bed7a6`。执行者原始工具身份、Work/成员 ID、Host capture 和 reporter authority 均由私有适配器投影，证据层级为局部 U/I。

- 作者修订内原两例通过，退出 0。独立 QA 新增的两条合成业务用例先遇到真实私有 scratch 路径缺失，`ENOENT`，退出 73，评估为 BLOCKED。补建私有 scratch 后，同一 QA 清单、用例定义、命令、逻辑执行者、工作目录和候选 SHA，实际两例通过、退出 0。此复验复用清单里的合成 attempt，产品 `verification-retry` 的换 attempt 和旧授权排空留待正式链。
- 预先冻结的负价业务判据在相同候选上真实失败并退出 1，评估为 FAIL。改失败报告为 skipped 字节得到 UNKNOWN。只改退出码得到 BLOCKED。隔离输入变体同时把退出投影改为 0 后，保留实际失败报告字节仍得到 FAIL。此变体的退出 0 为输入故障注入，原负价进程退出码为 1。
- 作者的实际输出与命令回执被独立 QA 清单拒绝。仅替换报告签发者摘要也被拒绝。另从候选树构造实际不同 Git commit `bfd14ee3934cef39cae46c627f2aa10936250213`，从该 commit 的 archive 在另一私有目录跑 QA，两条实际通过、退出 0。两个 Git tree、文件摘要相同，评估仍按不同的实际 commit 阻塞。
- 五个 Python 进程均已退出，11 条评估断言通过。作者原工作树 HEAD、跟踪文件联合摘要及干净状态前后一致。执行脚本没有启动 Electron、模型、网络或 Seatbelt。D22 的系统层证据保持独立。本轮正式整体用例增加 0。

## 还缺的真实生产连接

`src/main/index.ts:318` 把 M14 原工具权威与通用语义权威组装给 BotEvidenceService。`src/main/core/bots/m14-evidence-authority.ts:68` 的 native 命令证明为 `other`，通过 `commandObservation`（同文件 L97 左右）做被动读取。生产树 `assessSoftwareTestObservation` 只有定义及内部 schema 读取。缺主进程持有已批准清单、可信软件测试执行与独立 reporter，缺包含真实原工具身份及正反向 retained 重验的已类型化证据适配。旧 raw native 的操作 ID 直接升级会与 `evidence-service.ts` 现行每 WorkRun 原操作唯一及摘要校验起冲突。

最短正式接续路径是在已有硬只读和私有 scratch 授权下，由实际主进程冻结合同与当前版本，绑定实际独立 B 和授权运行，拿可重查的启动/终态、真实原报告和当前 SHA，通过评估形成绑定当前产物的 `actual-test` 证据。然后按 `quality-service.ts:183–205` 由实际 test review 消费证据，验证已归档真 FAIL 后提交 BLOCKED 被拒且累计不变。实际 BLOCKED 分支同时核旧尝试 settled 与授权排空，使用 `quality-service.ts:594–601` 的新 `verification-retry` 复验同目标并确认不要求作者提交新版本。

## 证据

`evidence/summary.json` 含每个进程的实得退出、合成用例判断及作者原工作树前后校验。逐进程 JSON 含实际快照和调用边界，原标准输出与错误分别留存。原 SHA 打包件、替代 commit 打包件、实验脚本和结果均列在 `manifest.sha256`。
