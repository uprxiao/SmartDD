# B13 右侧面板「＋」菜单外部点击（2026-12-04）

## 根因与改动

旧包的透明关闭按钮应固定覆盖视口，但 `.agent-panel-add>button` 的特异性高于遮罩规则，导致实际仅 28×28px。旧包在 1440×900 视口点击会话、文件面板、首页输入框外部区域均未关闭。只收紧普通加号按钮的样式选择器，排除 `.agent-context-scrim`，不修改菜单定位、键盘、原生网页遮罩租约或面板业务状态。

## 验证

- 旧包红测：3 项外部点击失败，另 5 项通过；实测遮罩 28×28px。[结果](red-result.json)、[旧菜单](old-menu.png)、[驱动](red-driver.snapshot.mjs)。
- 范围回归：`pnpm test:prepare` 成功，4 文件 163/163 通过。[日志](green-tests.txt)。
- 新包成包自检通过；独立 HOME/userData，实际 CDP 点击加号、会话区和文件区域，后两项命中 1440×900 的透明遮罩并关闭菜单。再次点击加号、菜单项、Escape 正常；打开本机合成网页并点击浏览器区域收起，网页活动标签保留且快照释放；首页输入区域外部点击及深色 1000×760 窄窗通过。15/15 断言通过；无模型 POST、无 renderer error、测试实例正常退出 code 0。[结果](result.json)、[驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)、[成包哈希](package.sha256)、[组件自检](package-smoke.json)。
- 夹具：本机旧 Codex CLI 路径已不存在，首次准备失败并保留[证据](fixture-startup-failure.json)。改用私有只输出版本、拒绝所有其它调用的 CLI 夹具，仅用于登记非被验收的任务配置；未模拟产品 UI 操作。新增浏览器测试首次未填写 Enter 的原生键码与回车文本，导致未提交 URL、没有本地 HTTP 请求；补齐实际键盘字段并核对输入值，在同一包哈希复验通过。[中途驱动失败](browser-driver-failure.json)。
- [菜单打开](task-menu.png)、[点击后](task-dismissed.png)、[首页](home-menu.png)、[浏览器菜单](browser-menu.png)、[浏览器关闭菜单](browser-dismissed.png)、[深色窄窗](dark-narrow-menu.png)。

本包同时保留 B12 输入框常规字重修复（其独立验证证据见 [B12](../20261204-composer-weight/README.md)）。仅关闭隔离测试 App；未替换日常 App。
