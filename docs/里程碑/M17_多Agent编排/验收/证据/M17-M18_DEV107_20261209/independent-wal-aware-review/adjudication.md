# DEV107 两个真实前置失败的独立只读裁决

当前原合同 M18-B003/B010（U/I/E）均保持部分，本批 **0 个新增整例**；不增加真实供应商/原生资格证据。仅对协调者明确已经终止的两个**本轮新隔离**数据根审计；未启动任何 App/CLI/外部、未读取任何凭据值或角色/记忆正文，未改原 DB/公共文件。原 v1 和 v2 不再重开或重发。

| | v1 Sz5Ai9 | v2 IxIv1k |
|---|---|---|
| 实际原 driver | exit1，启动初态外围断言 `capability_resource_leases` 非零 | exit1，实际 `independent current actual provider connection fixture` 的 Runtime.evaluate 超时 |
| 原真实 UI/原生动作 | 0 / 0 | 0 / 0 |
| 独立实际本机 relay | exit0、listenerClosed、0 events/0 outbound、未 arm 原连接 | 同样 0 events/0 outbound；本轮第一连通性未发 |
| App 真实退出 | PID78886 normal code0 signal null，原 driver 观察已不存在 | PID82584 未取得 normal exit；driver 最终时刻仍在，之后协调者观察原 PID 不存在。后者只证明物理终止，不是正常退出 |
| 精确最终 SQLite事实 | 170 表；6官方V1、1官方团队模板；0项目/Team/成员/历史/记忆/provider/profile/secret/Run/Task/Probe；38 startup leases全released，23 resource operations committed | 170表；6官方V1、1官方团队模板且原官方摘要不变；2项目/2目录、1 P1 Team/group、3独立成员，P1主架V2→同项目独架V1；1 已取消、未确认/未受理的合成历史Work，1私有和1团队当前记忆。P2未建Team；0 provider/profile/run-config/secret/Native资格/正式Run/Task/attempt；38 retained startup leases全released、23 resource operations committed |
| 原数据保全 | 主库闭后 immutable ro，字节 SHA/dev/inode/size 在读取前后完全相同，无sidecars | 原未正常退出保留 DB/WAL/SHM：直接 immutable 主文件只见旧 checkpoint（不能冒当前结果）；对其本轮合成数据作精确临时三件字节副本，只读有限身份/计数确认实际 WAL 里已提交 P1 夹具，审计副本已移除；原三件全部 SHA/dev/inode/size 严格不变。没有恢复/修改/checkpoint 原库 |

v1 原失败不是已发现生产业务缺陷：观察器把已经 `released` 的正常 retained startup leases 也要求物理零行。真实原记录保留；无需重复本根。

v2 由原 App 独立系统样本的**白名单符号**依次见 `SecItemAdd` / `SecKeychainItemCreateFromContent` / `makeLoginAuthUI` / `AuthorizationCopyRights` / `xpc_connection_send_message_with_reply_sync`。冻结生产 `src/main/core/ai/agent-service.ts:78–100` 在保存供应商 SQL 事务中先调用实际 secret 存储，再写供应商行；独立只读确认无持久 provider/profile/secret DB 行+原系统堆栈，符合此次 macOS Keychain/系统授权等待前置，尚未进入已批准 relay phase0。**不能据此断言实际系统 Keychain 最终有没有新增项目、用户是否同意或真实连接已可用**；不检查任何实际 Keychain/凭据，不提供替代方式。原完整堆栈不归档，仅保存五个已核符号及原 SHA。

- **B003：** 原真实官方副本 UI、名称/SOP/模型改动、两次真实新草案生成及首次取消、第二次采用和唯一实际保存均未执行。原DEV40 I 和旧局部E仍有效；本轮实际前置失败不算新增 E。
- **B010：** 本轮仅准备真实本地 P1 数据并验证 P2无Team；未通过真实 P2 入口选择实际 Profile/模型、生成/取消，不执行真实复制/确认。已归档 DEV25 原步骤2/3实际复制 E、DEV40c 官方目录真实 I仍分别有效；原步骤1实际 E缺失，P1轻夹具不替代原旧真实历史证。不得将局部准备写成全通过。

只保留安全证据白名单；不包含 DB/WAL/SHM、HOME、local sentinel、原始凭据、原始堆栈或未审原日志。不向外发送任何资料。
