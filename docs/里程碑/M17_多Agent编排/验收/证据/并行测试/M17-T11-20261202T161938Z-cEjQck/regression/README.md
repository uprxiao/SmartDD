# M17-T11 R9 REGRESSION：R8 合并候选的既有行为回归

冻结 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`，R0.3/T0.11/A0.10/R8 摘要均 SHA 校验通过。私有 git archive + APFS clone 已有 node_modules，顺序应用 R8 归档同源三补丁（R5 conditional、R7 terminal、R7 launch），补丁 SHA 与 R8 清单逐个相等；源码 SHA 与 R8 合并基线一致。原 `directory-queue.ts`、共享主进程路径额外冻结 hash；39 个默认回归测试文件逐个与 HEAD 字节一致。没有改生产源码、原始期望或用户日常实例。只用离线固定夹具、独立 HOME/TMPDIR/缓存、合成账号/数据、禁外部代理与 npm offline；本机 native PTY、Git、宿主 owned-command 原测试及少数 loopback/假协议夹具。未运行真实提供方/模型、真实 Claude/Agy CLI 的 opt-in live 专项、外部邮箱/数据库/SSH、日常 profile、正式 App/UI。

## 原有测试原装配（测试文件不改，合并源码已应用候选但未把所有装配切为 conditional）

| 组 | 目录／主要路径 | 文件／原有用例结果 |
|---|---|---|
| attempt-001 core | agent-task-service/run-service、M14 delegation/directory queue、switching、wiring、profile-launch、host business request/host CLI 合法契约、Git workspace、实际 owned-command/native PTY、project resources、live output、capability permission | 16 文件，332 通过／0 失败／1 原生条件 skip（P3 61 秒审批等待专项，默认未启用） |
| attempt-002 schedule | M16 F38 execution、ACP context/回归、native node 夹具、perf execution、workbench store/runtime、git-recovery/workspace/日历/历史/范围/通知 | 15 文件，109/109，0 skip |
| attempt-003 skills-driver | Skills projection/managed links/capability registry/service、MCP projection、task runtime、Codex app-server/Claude SDK 合成协议 | 8 文件，193/193，0 skip |

合计 **39 个互异测试文件、634 条原有断言通过、0 失败、1 条旧 gated skip**（默认装配覆盖）。逐文件账及全部原始 JSON/文本日志放于各 attempt；`case-counts.json` 汇总明细。不是 634 条 M17 正式验收用例，并非所有生产行为已接 conditional、manual/terminal 或 metadata lane。未修改真实生产 wiring，不因候选可编译/组件测试绿就宣布 M17 全链路完成。

## 带候选条件装配复验（与上面分账、不重复记为新增通过）

- attempt-004：R5 归档 C01、C03 两个既有 conditional 实际服务 probe 源不变，合并 R8 源码重新执行 **2/2**（11 条刻意过滤）；C01 普通同根 writer 并行、两既有 owner 逐一精确释放后 W/普通后续/M16 顺序且实际 ScheduleService occurrence completed；C03 M14 已排队子任务保持先于 W，M16 继后。check、SQLite 事实及清理收据复留；离线 Agent driver 不是实际模型。
- attempt-005：仅启用原有 `delegation-service.test.ts` 单一 fixture 构造器参数 `admissionPolicy:'conditional'`（原 R5 现成 `test-wiring-only.patch`），所有旧测试原期望不变；44 通过、0 失败、1 旧 P3 gated skip。P1 普通独立任务并行、G3 worktree/serial、E12/P3 宿主业务、取消及恢复等原断言均绿。保存原 test/hash、候选 test/hash、单行 patch/hash，结束还原冻结原测试。
- attempt-006：同一候选 fixture 单独运行旧 P3 被 gated 的真实 61 秒业务审批等待测试，明确启用 `M14_REVIEW_WALL_CLOCK=1`，原预期未改。1/1 通过（44 条按过滤排除，不是失败）：实测 **waitedMs=61060，budgetAtEffect=60000，effects=1**；等待期间业务 handler 未执行，实际取得 slot 后才开始完整执行时限。这是 HostBusinessRequests 的真实本机时钟测试、synthetic handler/driver；不是 M17 provider/token 成本预算功能或真正用户审批。
- attempt-007：私有合并主进程 `tsc --noEmit -p tsconfig.node.json` exit 0，0 diagnostics。仅 node tsconfig，不等同 web/全量 build/打包 App。
- 以上原始首轮都绿，没有为了得到绿而改期望、删除失败、偷偷重试。P3 原默认 gated skip 与后续明确启用的单独结果均保留。R9 不覆盖所有旧组件/平台；未计入 live/model/external tests。

## 仍未闭合

R8 各候选原有限制保持：元数据归属/终端通用 session 排空、正式生产 wiring/IPC、账本迁移／真实运行恢复、真实模型和 D04 尚未决；没有批准或实施产品决策。所有这里的结果仅是研发阶段合并候选兼容性证据，**正式用例通过仍为 0**。
