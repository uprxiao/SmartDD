# M17-T10 R8 TERMINAL：实际 Mac PTY session 证据边界

基线：HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7` 私有 git archive + 原依赖 APFS clone；冻结输入 SHA 已核对；R5+R7 私有候选补丁精确应用并复核哈希。R8 没有修改原生产、R5/R7 候选源码或业务装配，新增的是独立只读 native 研究观察器 `owned-tty-observer.cc` 及私有测试。实际 `PtyManager` + `AgentManualTerminals`、SQLite、原 macOS helper、真实私有 zsh 和普通短时前台 /bin/sleep；Workflow driver 离线替身。完全无用户日常实例/账号/外部目标/真实模型/UI；不做后台 job、脱离、权限规避或攻击。

## 原 helper 与候选证据比较

| 部分 | 实际验证／结论 |
|---|---|
| 原 native helper `native/applications/process-identity.cc:167–180` | `owned_group` 依据确切出生、root PID 作 pgrp、同 uid 与重复 pgrp 枚举；不是整个 session。 |
| 新私有只读观察器 | 以本轮真实 native PTY handle 给出的 leader PID + 出生为输入；仅接受实际 host 的直接子进程，核 leader sid=pid、pgid=pid、controlling TTY dev；只查这个仍存活的受控 TTY 的成员并逐成员核 sid、UID、TTY、出生、前台组及重复快照；变化/未证实即 unknown。不枚举全机进程，不读命令参数／环境，不发送信号，不在 root 未核实时查询 cached TTY。 |
| 证据边界 | 成功结果名称 `observed_live_tty`，范畴 `live-controlling-tty-members-only`；是当下有限观测，非 atomic session closure、所有历史创生后代或跨平台治理；不作为普适 owner release。真实 TTY 数字在不同时间/出生的新 shell 中复用（见两轮 facts），不是 durable identity。 |

## 真实验证账

- attempt-001 **原 pgrp 全 session 断言红 1/1**（其余 3 条按选择过滤未执行）：普通前台 job 的 session/controlling tty 与私有 shell 相同，pgid 为普通 job 自己的组，原 helper 只返回 shell 的 root group；所以“原 pgrp 覆盖整个 session”实际 false。保留原断言和原始日志。不把旧 helper 正确的 pgrp 契约误称产品缺陷。原红测 finally 用隔离 PTY 清理，随后只读核验已观察前台 job 的精确状态 stopped，非 T02 正常 logout 证据。
- attempt-002/003 **最终同一源码两次 3/3**（刻意不重跑基线红，共各 1 filter skip）。 T02 是未知收据保守断言，不是一般 session 排空通过。
- attempt-004 R7 原 6 条候选 fixture 对照（不改变源码／规则），attempt-005 两个旧组件回归；结果见 result.json。

| ID | 实际行为／判定 | 覆盖边界 |
|---|---|---|
| R8-T01 | 通过受控 shell native handle 得到 exact root PID/出生、session ID、tty dev；普通短时前台 job 是同 session 和 tty 且有自己的正常前台 pgrp；旧 root-group 观测只有 shell。正常 job 完成，精确 job 变 stopped；再看 live TTY 前台组回 root，shell 仍 alive，owner held。 | 已核本机 macOS 真实正常交互式 job control 的证据差异；只读观察未证明通用 session 释放。 |
| R8-T02 | 仍有真实 shell/普通前台 job 时 W 候选 queued。正常 job 完成后 W 仍 queued；显式在私有 shell 输入正常 `exit`，原 PTY exit receipt code 0，root 与已知 job 的 exact PID/birth 停止，原 root pgrp 空。但 live leader 不在后，观察器只能返回 unknown（未对存储的旧 TTY 作猜测）；R7 general terminal 仍 unknown/占有，W 仍 queued，无重新派发。 | **保留缺项**：此普通案例观察到关闭及已知成员停止，不代表整个任意交互式 session/all descendants 关闭；不能以此自动释放一般 terminal。 |
| R8-T03 | 两个实际独立 owned PTY 的 session/TTY 不同，观察各自受控成员而不混另一 shell；对同一隔离 handle 人为提供不匹配的旧出生回执，直接 unknown，没有读另一个 TTY。 | 证明受控 live-scoped 查询、旧回执拒绝；非任意 PID/TTY 全局观测、真实系统级隔离或安全沙箱。 |

## 未解决，必须继续保留

原 pgrp helper 不能升级为 session/all-descendants 证明；本观察器依赖仍可核验的 live shell，并且观测的是现时有 controlling TTY 的成员，正常 logout 后其可核验前提消失。没有已证明的稳定内核 session 生命周期持有者、跨 host crash 后完整所获进程约束、所有终端子进程覆盖或跨平台契约。单次或重复 live snapshot、最后一次当前成员名单、PTY exit code 0、旧数值 SID/TTY 或空根进程组 **都不能**替代完整退出证明。现行 R7 fixtureGroupOnly 不允许一般 terminal 使用，T02 证明仍 fail-closed。产品是否选择另行明确受限终端/提示/已有用户终端等待、取消及人工处置（D04）仍需用户决定；没有自动终止用户 shell，不借此变更旧有普通会话并行。生产 wiring/IPC 代际、正式迁移、真实 App/跨平台/完整 native session 排空均未完成。
