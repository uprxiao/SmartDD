# IES34 精确历史换包兼容观察

复用已封存 IES34 第三轮、原 App 和 QA 历史的同一闭库源。已核旧轮 manifest 0c3e78195e9bda275cf0aacce525f3a05974574d23f0f3cab4bab975102d743b。其原 Work/候选资料复制到本轮新的无凭据、无 WAL/SHM、未打开过的 userData。保留物理原 Git 作为只读定位。输入原库 SHA 3f59ec14bad9ab3acb98822a9939e3097b000635e645104bf8e67ebd197f40a0。原 Work bf0227df-61bb-4317-a76d-4912c48bccb2，Git d33908e8878b04caaafc9e6b2e8555662d592c1a，作者 V1 490697a5-f662-49e5-bd9d-502f68fa92a9，两条原审核历史的实际独立 QA Task 均为 908b962a-ef01-4056-967b-ad8b911e75fb。

预检流程。在收到独立新包验真和系统资源安排后，传同一个真实绝对包回执和协调者确认的新 ASAR，两步分别串行：

    ./run.sh --preflight /private/tmp/最新验包根/package-verification.json 最新ASAR
    ./run.sh --execute /private/tmp/最新验包根/package-verification.json 最新ASAR

现已使用明确的参考预检验证旧包回执和数据兼容。普通预检拒绝旧 ASAR 与旧 main 指纹。新包启动会读取该隔离实包实际 out/main/index.js 内容核原 Host 指纹，并绑定指定 PID/出生时间、程序路径、独立 HOME/userData、已验新包、回环 CDP 和实际 WebContents。后台操作无需共享前台、系统键鼠或人工。未跨包复用原资格。没有调用软件验证、继续 Work、发任务、重新派发或执行外部业务。

计划的最小 UI 顺序为主页、原项目团队、明确原 Work、任务页与真实作者行点击。以已证真实 Tab 导航把固定作者行及历史摘要带到视口。核实包仍显示当前作者 V1、同一旧受阻/实际通过历史，取原摘要和实际恢复状态截图。本轮没有展开原详情。闭库核匹配旧的两条历史、Scope、版本、原实际尝试和失败计数。比较业务表摘要、人工处置、Agent Task/Turn、实际能力 Run、委派、模型预检、软件启动/结束和新发行事件，证明零新尝试。宿主合法冷启状态迁移单列。

无新包执行记录。准备过程只用 Node/Python/Git 静态核对和已有完全封存资料。
