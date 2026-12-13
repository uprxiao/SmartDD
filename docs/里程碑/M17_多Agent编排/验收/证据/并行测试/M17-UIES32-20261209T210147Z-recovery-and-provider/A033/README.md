# M17-A033 原第 4–5 步边界复验

冻结包 ASAR 0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f，分支 feature/0.1.8，提交 8acea80a7f27a85499dd20c9b18f88c815c0c067。源码摘要与该包构建来源对应。读取的数据仅包含上一轮合成 Git Work 的固定字段。同一候选提交为 d33908e8878b04caaafc9e6b2e8555662d592c1a，原验证收据 5a8bdf05-a6cd-4013-a0f3-0a70e1a6ee5f，作者 V1 d255adfd-aecc-441d-9b31-9a3eee60e338。原始闭库审计的三文件 SHA 和本轮只读核对完全一致。

| 输入 | 默认测试环境 | 经工具批准的实际生产隔离环境 |
| --- | --- | --- |
| 原 Work 封存配方要求存在 necessary-fixture.txt | candidate-files-missing | candidate-files-missing |
| 独立对照配方使用同一提交、同一候选字节和固定两条断言，所需材料均在树中 | sandbox-unavailable | 两例均完整执行，退出 0，PASS |
| 原收据及 V1 的现行质量复验判定 | 允许进入同版复验质量条件 | 同结果 |
| 原收据的现行 Document、Native Qualification 及生产 Host 续接授权 | 均拒绝 | 均拒绝 |

独立对照使用同一配方摘要，两轮运行均检查相同的提交和 Git 树。正向执行时，当前生产运行器实际探针确认封存快照不可写、原工作树内容不可读、私有 scratch 完整读写。候选文件摘要、Git HEAD 和干净状态原值保留。生产受理的原批准配方也以相同 SHA 实际复查，其缺材料判断先于 scratch 创建，开启合法 scratch 仍无法提供密封 Git 树中缺失的文件。独立对照配方从未登记到原 Work。

本轮分别调用正在使用的三个生产续接授权实现。质量层认可原 BLOCKED 和同一作者 V1。原实际 Document 的续接分支仅接收 missing-output-supplement。它把 verification-retry 返回 false，生产 Host 也返回 false。这项结论来自确切旧审查与尝试行，使用隔离内存库测试，没有伪造排空或开工。材料齐全对照成功后，宿主同版续接授权仍拒绝。这是 I 的生产授权阻断证据。

原 Work 当前留在等待继续。闭库检查对该 Work 找到 0 条正式原生启动授权、0 条原成员 admission、0 条已发行复验。当前 App 的「继续」会要求原 Work 的实际准入、精确目标和预算。本次没有合法的 App 续接和新独立测试入口，原 BLOCKED 现场保持封存。

- src/main/core/bots/quality-service.ts:712，同一当前版本的原 BLOCKED 满足质量条件。
- src/main/core/bots/native-document-work.ts:371，原实际 native 续接授权只支持另一种受控动作。
- src/main/core/bots/context-runtime.ts:257，正式续接由生产 Host 检查原生授权。
- src/main/core/bots/attempt-service.ts:401，源尝试、原生授权与质量条件须共同通过才可新登记。
- src/main/core/bots/software-test-runner.ts:208，原已批准必要文件必须存在于准确 Git 提交，先于 scratch 创建。
- src/main/core/bots/software-evidence-authority.ts:137，原请求再次查询只回重复收据。新尝试与新的合法授权须先通过上一层。

最小可执行回归需要独立真实 B 用精确完整材料及已批准候选形成一次可恢复的 sandbox-unavailable，保留原软件验证、原 Work 和相同冻结规则。先验旧域实际正常终止、通知及完整排空，再经真实负责人为原独立 B 请求一次同目标 verification-retry。同一候选 SHA/作者 V1 保留，用生产 runner 在实际批准只读快照和私有 scratch 中复验，取得原独立角色的实际新收据与闭库可核轨迹。分别检查授权缺失、排空未证、已知 FAIL、候选或用例变动，要求零新尝试、零原生发行。完整 E/S 仍待原流程。
