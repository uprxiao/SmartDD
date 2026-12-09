# DEV22 · B034 历史封存成果真实 App（执行者 B）

- 冻结源 `6a92778d…` 295+19 路全前后相符，实际 asar `c48e321f…`、exe `937f479a…`、files broker / process-identity 均核。仅本轮新物理私有根，未移动/复制数据库 gate；原文件/真实 Git 全在该根。生产代码、公共账、Git 无修改。
- 前置为原测试 `executionFixture` 的受控 native/proof/质量输入（无实际模型、无 ACL 资格宣称），实际 SQLite、Bot 计划/尝试/成果提交、M14 GitWorkspaces.create / finalize、两独立工作副本、3 次实际 commit provenance。A V1/V2 同 artifact 不同 sealed MD SHA/commit/blob SHA，今日 HEAD/主根/P2 同名为不同字节；追加正常 `.gitattributes local.txt binary` 后仍核原封存文本。B 的独立真实封存通过正式 `actors.revoke`，P2 C 确认无 Run。
- **实际 DEV22 E 10/10 业务子判据通过**：V2 原件+原差异、实际 native select V1、V1原件只读真实 input/Save 无效、同版重选新 ref/旧 ref 无效、历史原件受控缺失拒绝/恢复同 inode 需要新 ref、历史 V1 diff 仍精确 sealed base/head/字节、原worktree受控缺失拒绝并原身份恢复、同项目B 撤权的封存原件和差异双拒、P2及Work scope切换无旧面板/越界只读IPC拒绝、返回合法V2 两原件。所有实际 Git HEAD/index、原文件、封存 MD、业务SQLite保护表、任务/run/turn数保持，0 active native、0 provider/secret/request/invocation。
- 首轮 PID3825 10业务绿、正常退出25s超时后原句柄fallback，runner 1，原红保留。只读源与原DB表明受控夹具仍3条 delegation delivery running，投影2父Task working（5个已停止的受控run、6 completed turns、0 pending request）。同物理根独立 PID12275 定向2/2：实际 `agentTasks.list` 表明相同2父 working；合法V2实读；`app.quit` ACK后真实原生提示「有 2 个 Agent 任务正在运行」默认取消。确切 PID/bundle CUA 原生点击实际「退出」，原ChildProcess **code0、signal null**，0 renderer errors。不是改业务/伪造终态；原退出红仍保留，证明是漏确认 native 对话。
- 定向 runner 1 的另一独立原因是退出正常关闭 WAL/SHM 后系统 sqlite3 直接 `-readonly` 报14，未改原证。确认 exact process 已退/无 WAL/SHM 后以 SQLite immutable read-only URI 读取原物理 DB，`post-normal-exit-check.exit=0`，全部前/后保护状态深度相同 SHA `4f8f14b3…`。两 PID 均 absent，四确切私有调试端口均无 listener；故障均恢复；CUA结束/UI释放。
- M18-B034 本轮覆盖全原 E 判据（合并最终生产 U/I 由协调者归账）；不擅自增加整例数。M17-A081 本轮实际成果原文件/历史引用/lease/权限及跨 scope，未重做普通任务 FileWorkspacePanel 全浏览筛选及所有 S；M17-A082 实际共享差异/历史版本，未执行新集成节点、浏览器及 PTY 全合同，均按本轮部分。原 DEV19b 红、DEV20附件绿另链；无实际模型/账号/外网。

详见 `coverage-final.json`、显式 `evidence-whitelist.json`；初轮业务/退出红与补验原件各自保留。
