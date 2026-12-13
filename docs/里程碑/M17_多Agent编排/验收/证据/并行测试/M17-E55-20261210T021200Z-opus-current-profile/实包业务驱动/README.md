# M17-A005 当前实包 UI 驱动

此目录是独立离线预检产物。冻结包为 macOS arm64，app.asar SHA-256 为 46cc3328c2627d1d7c94219757b53692d980f16526d64824d8a14d627d879f95。

当前包、源文件、CDP 语法和观察入口已经核对。原 Profile 的实时连接成功不能代替正式受管角色资格，驱动将在任何业务发送前检查 botNativeProfile.status 的 verified 状态、原请求 ID 和 proofDigest。首次真实 UI 执行未开始。

## 执行输入

协调者在自己拥有的隔离运行目录准备无凭据的 handoff.json，字段参照 handoff.template.json。runtimeRoot 的 home、userData、tmp 及 projectDirectory 须已存在，projectDirectory 仅包含批准的非正式合成项目文件。默认沿用其 home 作为 CLI 主目录，实际已有单独 CLI 主目录时写 cliHome 的物理绝对路径。proofDigest 可在已取得正式资格回执后写入，以增加已知摘要的精确比对。

可选的 projectId、teamId、workTypeId、directoryId 必须成组提供，且对应同一真实已登记的单人项目团队。省略该组时，驱动经真实 UI 新建项目、专用工作类型、Bot 和单人团队。受管资格检查仍在所有业务 UI 动作前执行。

在协调者确认当前受管资格和外部执行授权都已具备后执行，以下环境变量换成该隔离目录下的准确路径。

    /usr/bin/env -i PATH=/usr/bin:/bin HOME=/private/tmp/OWNED/live/home TMPDIR=/private/tmp/OWNED/live/tmp LANG=en_US.UTF-8 /opt/homebrew/bin/node /private/tmp/willyou-a005-ui-live-driver.A4LmIyRz/driver.mjs --run /private/tmp/OWNED/handoff.json

## 实际验收判据

- 真群“普通问答”显示原成功回执和同一负责人实际摘要回复。发送前后 Work 列表保持相同。
- 真实新建一条非代码文档 Work。核同一需求版本 V1 的准确正文与可判定 AC1，确认后至受理前无 Run。
- 由实际负责人经 UI 准备计划。宿主应产生一条非代码文档计划节点及原文档证明，运行启动预检后按同一原键接受。
- 等待唯一正式 Work Run 的原交付结果。由“成果”页查看原版本和可见真实判决，并核真实作者、原输出 V1、原验收证据、同一交付回执和合成项目文件未变。

后台操作只用目标绑定的 CDP Input。原实例身份或原回执不明时不重发。最后仅在已核原进程及业务安全收尾后触发正常退出并核端口关闭。当前包中没有执行 UI 或外部请求。正向单人场景不替代正式 A005 安全复核条件的反向用例。
