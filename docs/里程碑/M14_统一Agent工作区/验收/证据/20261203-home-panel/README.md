# 2026-12-03 B08：首页首次发送时右侧文件栏不应自动打开

基线 `b36d4d8a4`，`feature/0.1.7-bugfix`。WillYou 0.1.7、macOS arm64，原生 Codex 0.171.0。验收包 app.asar SHA-256 `741f5081e641f783d814096d752a72091520b381873987e21a988c6acbcda9a2`。[源码哈希](source.sha256)、[包哈希](package.sha256)。

## 根因与修复

首页每次新建草稿会收起自己的文件栏，而普通任务导航读取独立的全局已保存打开偏好。首次发送成功的普通消息和目标分支均调用普通导航，因此上一任务打开过文件栏时会在新任务里重新打开。新增专用的首次发送导航，使其原子继承跳转时首页实际可见状态，不改已保存的其他任务偏好。首次进入后的手动开关以实际可见状态为依据并正常保存；普通已有任务导航与明确展示网页等入口保持不变。

原型 `prototypes/m6-codex/src/App.jsx` 已在进入首页时收起、创建时只切换任务路由，无需改原型。需求 R01 对应 A43/A73。

## 范围验证

- 旧实现新增实际 HomeView 操作测试：4/4 失败，分别为关闭首页的 Enter 发送、明确打开的首页发送、迟到提交期间关闭、目标启动。[红测](red-tests.txt)。
- 修复后 7 个受影响前端测试文件，169/169 通过（含四个新增场景；其余首页草稿、任务面板、宽度偏好、浏览器呈现和打开／关闭竞态回归）。[绿测](green-tests.txt)。
- 类型检查 exit 0；`pnpm package` 正常完成，sqlite、pty、voice、file broker、office renderer、file watcher 包内自检通过。[类型](typecheck.txt)、[组件自检](package-smoke.json)。
- 真实 App：独立 HOME 与 userData、后台 CDP 输入操作（检查 PID、程序路径、控件可见和遮挡），真实本机 Codex + 只在回环监听的合成 Responses 夹具，未连接日常实例或真实模型。RPC 仅用于准备独立项目/既有任务/供应商与只读观察，目标新任务通过真实 UI 创建。两轮模型请求、37/37 断言通过，退出 code 0、无 renderer errors。[结果](result.json)、[驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)。

| 场景 | 实际结果／证据 |
|---|---|
| 从已有任务手动打开文件栏，进入首页 | 首页收起，旧任务打开偏好不变。[截图](00-home-collapsed.png) |
| 首页 Enter 启动新任务 | 执行中右侧完全收起且右上角仍有打开按钮；[截图](collapsed-working.png)。完成后仍收起；[截图](collapsed-done.png)。 |
| 新任务右上角手动打开 | 文件栏已显示；显式选择原既有任务仍沿用旧偏好；手动收起持久化。[截图](03-manual-open.png) |
| 用户在首页明确打开后，点击发送 | 执行中及完成后保持打开，不静默改变旧任务偏好；[首页](04-home-open.png)、[执行中](open-working.png)、[完成](open-done.png)。 |
| 新任务手动收起 | 右侧消失，入口仍可用。[截图](07-manual-close.png) |

安装待用户明确确认，以保护当前正在执行的日常任务；本次验收实例仅关闭自己。
