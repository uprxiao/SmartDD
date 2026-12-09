# M17-A087 原 A2.0 四步骤独立结论（DEV60）

原合同层级 U/I/S，F4/F9，不是 E 或真实供应商专项。第四步原文“从确证原字节恢复**或**由原作者走合法新版，在原工作继续”，按任选且可证的前者，不制造实际 Native 资格或用户操作，不再发送未知原请求。未改变原用例/产品/公共账。

| 原步骤及预期 | 实际证据与边界 |
|---|---|
| 1. Stage / 落盘未登记 / 已登记回执未返回 / 已登记文件缺失四个预声明窗口，重启核原 Work、实际 file/hash/journal/DB | DEV17 `A2-A087-stage-crash/formal-a087-stage-crash-report.json`: 真独立 OS 子进程 stage-only write+fsync，原未link、未注册精确61B；唯一自有进程实际SIGKILL、重开真实同库未知原字节保留，只在确认具体中断后精确 abort。DEV22 `A2-A087-remaining-cuts/formal-a087-other-cuts.json`: 真独立子两次 SIGKILL（linked/fsynced未登记、已commit未交原回执），四后继原物理库新进程正常退出，原文件缺失对照/恢复亦实证。原 report 明确非实际 Native/整个 App 每断点强杀，不扩展。DEV17→DEV60 content prepare/register/abort 整段字节相同，read 仅辅助函数提取；DEV22→DEV60 七核心及Schema SHA完全相同，变更边界见 `source-continuity.json`。 |
| 2. 原精确 key 同意图/异意图；只存唯一已登记原收据，未知不重发 | 原DEV09真实事务/DEV22确知原commit后独立新进程同原键回原唯一V1，异意图冲突，Work/Task/Run/attempt不增。本轮现行新库仅通过确知原已登记原request的**只读** lookup (`repo.byRequest`)，未重复submit或查询后再发；同份原收据完整。 |
| 3. 未登记或 hash 不符不得接收，缺失/不符可见受阻，其他已提交不清 | 原DEV17/22未登记实际物理文件不可读，未知保留；当前 DEV60 `evidence/missing-observation.json` 真实新进程ENOENT在原content/repo/known-key查询三处拒绝；`wrong-observation.json` 同物理路径、同2205B但明确异SHA三处真实拒，原表/原journal 已提交保持，无下游或假版。本轮 `audit-closed` 确证所有27已注册文件原SHA、实际物理归属和长度、38保护表。 |
| 4. 任选确知原文件恢复或合法作者新版本，并在原工作继续；R09 重启必须手动继续 | 本轮同原物理原file inode、原2205B SHA、同 V1/Task/Run/Attempt/原key `restored-observation.json`；第四独立真实Node进程 `recover-continue-observation.json` 调真实 BotWorkControl.recoverAtStartup 在同原Work `running→awaiting-continue`，不自动发行；无权/旧版本真实拒，F4明确受控本地真实当期预检检查原字节、原任务终态、原资源/范围，实际可信本地用户控制器正确一次同原Run继续，原两旧业务源/文件/一attempt/一版本、预算等原行不变，唯一合法R09+用户决定。本轮无实际 Native 资格、无驱动/模型调用或效果监听，不冒正向物理 Native/供应商。R09真实App原系统证据复用：`A087-R09-actual-reuse.json` 精确DEV35真实实包同原Work从 running→awaiting-continue，原两文档全字节保留、旧结果仅安全查询/未发行；其驱动红与原正常退未证明确留存。DEV37同原Work两真实App正常重开退出、原行/源保持、0外部请求。DEV35/37的 `work-control/index/agent-store` 与DEV60整文件 SHA一致，recovery原方法一致，原真实App重启证据与现行同原A087独立真实服务控制组合，不将另一个 Work 冒当前文档恢复。 |

**独立判定：建议原 U/I/S 整条闭合。** 原四业务断点真实物理覆盖＋现行原字节/hash读拒/恢复＋同一原Work真实局部服务显式继续＋同精确生产恢复逻辑的既有实际 App 重启系统证据满足原 A2.0；不新增未写的 E 层或 Native 资格成功。当前 A087 新物理样本**没有启动真实 App**；同库真GUI为可选增强，待协调者统筹，绝不冒实测。若因新宿主 guard 或 reviewer 要求另做真正同库 App R09，则先核新包源、精确安全白名单；当前确无实际资格，正常点击继续原样拒，禁止制造资格、不再发真实或替身模型。

`A087-E-immutable-ready.json` 是全新的独立安全夹具，不是接受原已知旧真实库。28项在途/未知/凭据等全0；初始合成受控源两个记录都经真实本地 Store terminal+finish，均无实际进程/供应商，也不冒系统 ACL；四个独立物理 worker exit0、WAL/SHM 无、精确 DB holder 空。仅对新根业已明确的 worker 证明，不重开任何旧物理根。`post-audit-e.py` 只读，未运行；若后续确实同库真 App，预期唯一业务变化是 R09 等待继续及一条 host 事件，合法缺资格拒不追加用户决定或业务发行。
