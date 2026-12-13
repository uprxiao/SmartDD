# A101 第 3 步旧证复核和 R465 集成补验

正式合约为 A2.0 第 196 行、F12、R03/R07/R08/R13/R19/R28/R29、I/E/S。R465 使用 feature/0.1.8，ASAR a991606e622b208e5e5f7ca5d7e36fd42a4ed95d3eaa7ec1319c8d757785c127。

| 原判据 | 已有及本轮证据 | 未取得的实包证据 |
| --- | --- | --- |
| 缺绑定 | E466 attempt-003 实际团队启用 ON 未选择独立成员，保存被拒且原 OFF 保留。指定真实 B 后保留修订 3。I 同冻结 ON 下错节点也准确报缺冻结必要候选 | 本轮无需重复旧真实空绑定操作 |
| 错 reviewer | I 真实产品拒绝同一规则指定 B、实际计划节点为另外合成成员，明确报告两项绑定诊断且零 WorkRun。改回 B 后唯一接受。同一 V2 检查，真实受控 L 经正常服务接口不能代替 B，零业务变化 | 当前实际原生业务的错 reviewer 如需补 E/S 仍独立记录 |
| 旧版 PASS | UIES104 A030 是真实宿主/SQLite 旧版 PASS 与当前拒，受控角色且非 A101。新增 I 同 Work/F12 frozen ON 用真实受管 Git 工作树发布 V1/V2。旧 V1 真宿主 PASS 留历史，V2 原两维未审时拒最终 QA。指定 B 旧目标再次确认被宿主明确拒，实际 QA 0 尝试/0 发行动作 | 当前同一实际 ON Work 预设 V1 FAIL，不能将这一业务负例计为 V1 PASS。需保留独立旧真 PASS 对照的 I 层边界 |
| 缺维度与当前不符合 | DEV09 原 ON 无审不准 reserve，缺维度拒。新增 I 从同样冻结 ON 的 V2 对照中缺维度拒，未入账；通过收据只有 B 安全终结后才允许单次 QA reserve，输入是 V2 原件及 V2 报告。独立的 V1 专项测试失败作为原作者 V2 返工触发，最终 QA 保持未发 | 当前 R465 实包自然业务保存当版独立 FAIL、确切版本和 Git SHA、正式 QA 不受理且无下发，随后同 B 同角色复审 V2。原 QA 基线复现单列 |

R456 到 R465 的 plan-validation 与 quality-engine 完整文件相同。quality-service 的 reviewHistory、checkContract、submitReview、checkOnArtifact 精确方法字节相同；dependencyReady 与 admission-service 已变化。本轮在 R465 真实代码重新执行补项。旧 IES06 有七份历史辅助文件当前归档缺失，现存二十份哈希相符；当前真实缺绑定取 E466 全量清单。

仅使用私有合成 Git、SQLite、真实 Host 计划、接受、否决、收据和业务门。角色/社会化评审事实、原生下发及排空证明按现成 I 夹具受控。本轮无 GUI、实际原生供应商请求或真实账号，正式 E/S 及整条状态由协调者按原合同归账。

复现指令

```sh
python3 /private/tmp/willyou-a101-negative-contract.UdycJW8s/verify.py
python3 /private/tmp/willyou-a101-negative-contract.UdycJW8s/patch-test.py
/bin/sh /private/tmp/willyou-a101-negative-contract.UdycJW8s/run-i.sh run-new
```

最终原结果位于 run-07。run-01 至 run-05 保留依赖和夹具调试失败，run-06 为首轮修正，run-07 加强同角色、精确拒绝、缺维度和收尾守卫。测试不改生产代码。用于集成的完整最小补丁为 a101-frozen-on.private.patch。
