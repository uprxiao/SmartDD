# 2026-11-29 定时任务可靠性缺陷专项

用户批准范围：定时专属任务不混入普通任务、复用会话报错诊断、定时执行结果和有限恢复；不扩展为通用 Workflow。依据当前 bugfix 分支及用户反馈，保留原有计划、授权、绑定、历史和数据路径。

## 实现与边界

- 创建来源记录计划及发生身份，旧任务按真实首次定时输入和创建时间识别；计划绑定普通任务不变，委派后代继承专属归属。普通侧栏、搜索、归档、指定绑定入口过滤；运行详情的原任务直达仍可用。
- Antigravity 按原工具 ID 持续接收有限命令的晚到 ACP 事件；原生 SQLite 回执以结构化精确身份验证，失败退出码不会被 ACP 的完成状态掩盖；有界等待，未知不自动重放。常驻不阻塞。阶段性文本不充当最终回复。
- 运行结果区始终可查看实际操作回执、次数和失败原因；部分工具成功同时有失败显示部分成功，不证明业务目标。旧提前完成记录只读显示待核对及能证明的原回执。无法核对时保留未知，不补造结果。
- 默认不自动重做已受理输入；显式选完全访问并开启 Git 网络失败恢复后，仅在前提成立时重试 `git pull --ff-only` 或单级目录形式，隔 1 分钟最多两次，分别保存尝试和终态；不处理任意脚本、脏仓库、冲突、未知回执或权限／配置变化。已成功的命令、重复文本但独立身份命令不会自动重做。
- 原上游 HTTP400 拒绝的服务端内部根因无法仅凭本地唯一证实。本轮增加本地转发凭据一致性检查及按 generation 请求诊断；匹配的原 Key 不重写，保留真实 HTTP/request ID，不输出凭据明文，不自动换账号或模型。真实 agy 合成旧会话 400、新会话成功、同旧会话恢复成功均验证；未访问实际供应商、未验证实际线上历史 HTTP400 不再出现。

## 软件验证

- 原版本有真实红测：独立 SQLite/ACP 回归复现提前结束、晚到回执丢失、进程退出仍完成；普通任务过滤和错误诊断红测。见 [证据](evidence-20261129-schedule-reliability/)；隔离夹具失败与沙箱环回权限失败记录亦保留。
- 最终相关范围 `20` 个测试文件、`304/304` 通过（实际 agy CLI 和本机合成 HTTP，不用日常 Key）；[范围测试](evidence-20261129-schedule-reliability/range-verified.txt)。包含 9 条 full-chain ACP 用例、实际临时 Git 回归、所有既有相邻用例和真实原生鉴权；无全量里程碑或全库测试声称。
- `pnpm typecheck` 通过；共享原型 M16 模型测试 `30/30`。

## 打包与真实 App

- `pnpm package` 成功，macOS arm64 `WillYou.app`，本轮最终 `app.asar` SHA256 `f2d0c933c4b637c6227694483ca7e1b84dbfd35cec22063a896866d40f076123`；SQLite、PTY、voiceBridge、fileBroker、officeRenderer、fileWatcher 原生 smoke 均通过。
- 实际 App：私有 HOME/userData、合成项目、无凭据本机 Codex Responses 夹具，后台 CDP 真实点击、键盘输入和保存。实际创建项目定时任务、选择完全访问、确认默认关闭 Git 恢复、暂停未来触发、立即运行；真实 shell 短命令返回退出码 7，运行中保持占用且展示回执、结束后失败而非完成、有 1 项真实失败及原最终回复；从运行详情进入原任务；普通项目和搜索只显示普通任务；未出现 renderer 错误。21/21 实际断言通过、正常退出 code 0、模型夹具无人工失败、没有使用用户密钥或写日常项目。 [报告](evidence-20261129-schedule-reliability/actual-report.json) · [执行中截图](evidence-20261129-schedule-reliability/running.png) · [结果截图](evidence-20261129-schedule-reliability/final-receipt.png) · [普通任务截图](evidence-20261129-schedule-reliability/ordinary-sidebar.png)。
- 实际 App 最初 Antigravity 合成 Key 写入隔离环境时超时，主进程安全存储未返回；未使用或重置用户钥匙串，没有保存合成凭据，原隔离 App 正常退出未取得，测试 harness 仅清理它自己的进程。改用 keyless 夹具，原下拉键盘驱动失败后换已验证字符选择，实际 shell 首次回包是中间 session ID，夹具错误地产生合成服务失败；改为同命令有界等待完整回包，最终上述 21 项全绿。各旧失败保留证据，不计入通过。真实 agy + synthetic HTTP 鉴权及 late ACP 另在软件/进程层通过，不能将 keyless App 结果当真实 Antigravity 供应商或系统安全存储测试。
- 仅验证本轮改动 macOS arm64，重试的真实 Git fast-forward 在私有临时仓库验证；未访问用户七个仓库、未触发真实定时计划、未接真实供应商、未运行 Windows/Linux 或 Intel 真机，不宣称原历史 400 上游根因已证实。验证阶段未安装日常 App。


## 本机安装（2026-11-29 10:42）

- 用户确认替换；安装前核实旧版主进程已退出。先在 `/Applications` 复制并校验新包，再移走旧版及完成替换，未修改用户数据目录。
- 安装位置：`/Applications/WillYou.app`，版本 `0.1.7`，`app.asar` SHA256 与上述验收包一致，严格代码签名校验通过，实际启动进程 PID `18619`，启动后复核正常运行。
- 旧版备份：`~/Downloads/WillYou-旧版备份-0.1.7-20261129-104223.app`，其 `app.asar` SHA256 `efa559c8ba4e0e7a5ebb6959b6efd409bb354569c4ddb9c3186e1ee8310cf4df` 与替换前一致。
- 按 bugfix 流程将对应源码和证据提交当前 `feature/0.1.7-bugfix` 分支；不推送、不改版本、不打 tag。安装检查只核对包及启动，不触发真实计划。
