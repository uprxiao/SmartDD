# M14-A25 同一个 Codex 父任务的真实任务树与目标

准备就绪，**此同树方式尚未执行**。仅用当前已验证的 Codex app-server 0.169.0、回环合成模型、新建私有任务、已有零连接插件和实际产品权限。源提交、ASAR 和启动动作按独占编号冻结。

1. 从真实目标输入设置 `/goal`，观察同一 `taskId / bindingId / revision` 的原生目标 active。取数据库中此任务的第一个原生自动 turnId/runId。模型通过真实 `wy_targets` 获取目标修订，再通过真实 `wy_delegate` 派一个受管只读子，通过 `multi_agent_v1.spawn_agent` 派另一个原生子，等待本地插件审批。两种子各自持有真实原生模型请求。原生后台 nodeId 必须来自 `spawn_agent` 同一 call_id 返回的 `agent_id` 并在原父 run 下被生产驱动记为 running。
2. 三项活动实际成立后，仍在原父回合里从真实目标卡点“暂停”，核父回合未被中断，然后才释放原父回合的模型响应。记录原回合 completed，同时核原生后台、受管子、业务请求仍在。真实点子卡片进入再返回；同一原请求仍可操作。
3. 逐项收口。独立原生后台由同一 nodeId 得出完成，业务请求和托管子仍活跃。真实批准原业务后效果及调用各一次，回执经同一 operationId 收口，子仍运行。然后结束托管子并让原结果回到同一父任务。核原父回合始终 completed，界面显示整树已完成，原目标仍暂停，原审批与新请求均已清空。
4. 真实点原目标的“继续”，只有这时从原生界面驱动对应的模型路径提交真正公开的 `update_goal`。同一 call_id 的 native receipt 必须返回 complete，且原 objective、创建时刻、native thread、任务、binding、revision 均一致。原父 turnId 在全流程保持原记录。退出清场独立取证。

这里选择显式暂停确保整树可见的空闲点有稳定自然边界，避免把目标自身正常自动续跑当任务树仍未收口。此分支的暂停是明确的用户操作。等待子任务自动暂停已由早先 088 及 I 层另行取证。现行 A25 判据不变。

## 实际来源和仍待确认的组合边界

- `spawn_agent` 由 038 的原生 rollout 同 call ID 和真实 agent id 支撑。A29 037 实测父轮停止后该原生子仍活跃，冻版驱动按独立 child thread 映射 `node.state`。没有用普通 shell 或 App 子任务代替原生后台。 [A29 证据](../../evidence-1c9022486-a29-final/README.md)
- 120 已验证真实 Claude 任务树收口及这个本机插件的实际审批与单次效果。122 已验证真实 Codex 原生 `update_goal` 的 call ID、绑定、原生 thread、active 到 complete。三项协议见 [既有记录形状](observed-protocol.json)。这些独立实包记录供夹具编制参考。Codex 父对本插件的实际工具目录、收到 `awaiting_user`、新组合时序与最终同树结果，必须跑本轴后再归账。
- 原 App 的独立目标 121 在默认受管 runner 的 3425 bind 遭 EPERM 而退出，未启动 App。此组合还需运行宿主具备项目原生沙箱和回环权限，产品仍采用原生权限路径。

已通过 Node/zsh 语法、静态 CDP 和两项无 App 协议验证，其中反馈面包括错误 call_id、缺原生目标上下文、提早 native 请求、三道独立完成门闩。协议测试不计实包通过。 [预检](preflight.log) · [SHA-256](SHA256SUMS)

确认独占 App／3425 后，从 `/private/tmp/willyou-m14-stage6.WRvdST/source` 运行一次。

```sh
M14_EXPECTED_SOURCE_COMMIT=<完整候选提交> \
M14_EXPECTED_ASAR_SHA256=<候选 ASAR 哈希> \
  /private/tmp/willyou-m14-stage6.WRvdST/g03/prep-next/a25-codex-tree/run-a25-codex-tree.sh attempt-<新编号>
```
