# M17-T09 R7 TERMINAL：手动/首页终端实体占用研究

**基线**：生产被冻结为 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，R0.3/T0.9/A0.8/R6 摘要校验通过；R5 conditional patch 校验后应用于私有归档副本，私有 terminal-candidate.patch 仅另改三个文件。无生产或正式应用装配、真实 Agent/模型/账户/用户数据。测试用真实 SQLite、真实 native PtyManager + 独立 HOME 的本机 zsh（写入固定私有测试标记），真实已构建 macOS native helper，Agent Driver/排空为离线 fixture。源文件、helper 和补丁均有 SHA。

## 事实、红测、候选、复测

- **R7-B0**（attempt-001）重新执行 R6-W03 对原 R5 未适配的实际合法终端路径：在普通私有 shell 存活时 W 的实际状态为 active，预期 queued，1 断言红。保留原失败和事实；未在 W 运行时向 shell 发送写命令。
- **候选设计**：独立 terminal owner 台账可绑定 task key 或 host/home key，不冒充 Agent task_id；在 native spawn 之前按已登记根实体持久注册 preparing；同步检查已存在 workflow pending/exclusive tail 后才接受新终端。R5 同根 exclusive 获取时检查 terminal owner 未释放。启动后另核当前 native handle 中的 PTY ID、PID、出生、进程组首领；保存不确定身份而不是猜测。显式 close/exit receipt 与释放分离，未知占用保留。老 PTY ID/owner 不能操作新 generation。首次候选 attempt-002 4/4。
- **最终重复**：attempt-003 / 004 同一 fixture 源两轮，均 6/6，动态 UUID/PID 不同，判据一致。五条正向或保守候选断言及一条缺项判据 T04，不能把 6 个绿色断言当成 6 个正式准入通过。
- **旧回归** attempt-005：manual-terminal.test.ts 3/3 + pty-manager.test.ts 2/2，共 5/5；默认老装配，不改变不含候选的行为；真实原有 PTY 身份/输入/退出测试。无 UI 或生产 wiring。

| ID | 实际候选测试事实 | 结论边界 |
|---|---|---|
| T01 | 实际 task open + 命名 home openAt 两个真实 PTY 在同一根（含 realpath 别名）。每次 spawn 之前观察 preparing 账本。各 handle 有不同 PID+出生且 native group 核验为 running；无 M17 可并存，随后持有两 PTY 时 W 与同根新普通 turn 均 queued；同根新的 named shell 不取得资格，既有 shell 不被自动 kill；异根 PTY 与 Agent turn 正常。显式关闭第一 shell 并实测精确退出/组空仍待另一只；第二 native exit 后人为注入 group unknown，保持 unknown；恢复真实 native group stopped、exact owner proof 后释放，W 优先于晚到 turn，重复释放无效果。 | 已验证受控、无其他 job-control group 的私有 fixture 内一致性；同根 manual 新入口行为是候选拒绝/提示，不是产品批准的 UX。 |
| T02 | 已释放旧 generation 后同 key 重开获得新 PTY+owner；旧 expected PTY ID 的 close 拒绝、重复旧 exit/reconcile 不改变存活新 owner；新 shell 精确退出后释放。 | close 显式 expectedPtyId 是候选宿主契约；现行生产 controller 仍用 key-only close，尚未迁移 IPC/UI。 |
| T03 | 未登记根在准备前拒绝，无记录；注入真实 spawn 调用前的异常（未 fork）时 adapter 没有可信 no-fork receipt，保留 unknown；待 W 阻塞，原 key 不重开，模拟关协调器/重开 SQLite 后仍保留。 | 模拟 host/连接重开，不是 SIGKILL。明确 no-fork receipt/人工修复政策未定，不能以异常即 absence。 |
| T04 | 真正一般 interactive 模式设为不具备已证的 group-only 约束；真实 shell 退出、helper 显示 exact process group stopped，仍保留 owner unknown、W queued。 | **明确未解决**：native helper 是同进程组，不是完整 session/所有后代。不能为一般用户登录 shell 用这个组证明实现最终释放。 |
| T05 | 无 W claim 时同根两个真实普通手动 shell 与两个独立普通 Agent turn 同时占有，完全保持 R5 并行语义。 | Agent turn 为离线驱动，native PTY 为真实。未做并发真实写入。 |
| T06 | 真实 PTY fork 成功，单独 fixture observer 看到 PID/出生，但 coordinator identity 收据人为设为不可用；原 shell 不被候选杀；W 等待，在显式关闭后独立 helper 确认 group stopped，但 candidate initial birth 未绑定，仍 unknown。 | 未确认初始绑定不能以后看到 PID 代填。不是任意 PID 寻址或生产绕过，不自动修复。 |

## 不可把原语当完整终端治理

1. `native/applications/process-identity.cc:167–180` 的 `owned_group` 按 root PID 为 pgrp、birth 与组成员核验；不会证明一般互动 shell 的 session（job control 可能持不同进程组）或独立生命周期。此处**未启动跨组/逃逸进程**，不以此证明通常所有后代排空。私有候选明确用 `fixtureGroupOnly`，T04 在 false 时保持 unknown。真实全 session 排空、系统/平台差异、可能无法验证时的产品选择未完成，不能把 fixtureGroupOnly 当可由 UI/用户任意声明的权限。
2. 仍未完成生产 wiring：task/home 实际 AgentManualTerminals 路径及 native PTY 已测试，home 身份以 host 已登记根夹具映射；未测试真实项目注册、renderer、home RPC/IPC、旧 app 启动前已经存在的 shell 回收/登记、全应用退出或其他通用 PTY 入口。生产 controller key-only close 没有 expected generation，必须迁移后方可正式声称 stale-close 安全。
3. recheck 是候选 host 方法，不是可靠跨 host lease repair、通用 no-fork 证明或恢复 UI。真实未确认启动/退出未知不得超时自动释放。不替用户选择禁止/自动杀人工 shell 或关闭其他并行；待人提示、取消及恢复语义仍需设计和 D04 决策。
4. 现有 PTY native birth+group 观测适合受控 fixture；不是安全沙箱、外部终端或文件系统独占控制。无真实模型、账户、联网、日常实例、真实业务 App/正式集成。
