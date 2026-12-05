# B12 输入框常规字重（2026-12-04）

用户反馈任务输入框文字比回复正文粗。现有普通助理正文已明确使用 400，两个输入框继承 `body` 的 430，造成中文字形可见差异。本批仅让会话输入框及首页输入框明确使用 400，不改变全局字体、字号、正文强调、行高、控件或输入逻辑。

- **旧包红测**：macOS arm64 WillYou 0.1.7，独立 HOME/userData。合成助理正文和真实 CDP 输入相同中英文字，任务、首页及恢复草稿实际为 430，普通正文 400，明示加粗 600。三项字重断言失败，其余七项通过。[旧包结果](red-result.json)、[截图](before.png)、[红测驱动](red-driver.snapshot.mjs)。
- **范围回归**：先 `pnpm test:prepare`，任务视图 125/125，首页应用提示、首页 Agent 控件及输入菜单 51/51，共 176/176。CSS-only 改动不涉及后端或类型契约。[测试准备](test-prepare.json)、[绿测](green-tests.txt)。
- **新包实测**：`pnpm package` 成功，打包组件自检通过。独立 HOME/userData、私有合成历史、无真实模型请求。通过 CDP 实际点击及输入，比较计算字重、字体、字号；通过 Chromium 模拟系统颜色偏好切换浅/深色，再打开任务核对草稿恢复。15/15 断言通过，普通正文和任务/首页输入均为 400，正文明确加粗保持 600，14px 字号及字体相同；无渲染错误，两次正常退出 code 0。该测试不声称原生 macOS IME 技术验收。
- [新包结果](result.json)、[新包截图](after.png)、[深色](dark.png)、[首页](home.png)、[深色首页](dark-home.png)、[驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)、[包哈希](package.sha256)、[打包组件自检](package-smoke.json)、[源码哈希](source.sha256)、[基础提交](base-commit.txt)。

仅退出本轮独立测试进程。尚未安装日常 App。
