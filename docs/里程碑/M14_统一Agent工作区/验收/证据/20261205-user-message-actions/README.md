# B15 用户历史消息操作（2026-12-05）

用户确认自身消息在悬停时显示原始发送时间、复制和编辑操作。采用 WillYou 既有消息样式与编辑弹框；编辑确认仅填回当前输入框，不修改原消息或后续历史、不自动发送。完整文字经现有条目修订读取机制取得，已有草稿提示替换，保留当前输入框附件，不复制历史附件。

## 结果

- 原实现无入口，先新增 3 项行为红测，均按缺少消息操作失败；实现后补已有草稿附件和归档用例。3 个范围文件共 158/158 通过，node/web 类型检查 exit 0。[红测](red-tests.txt)、[范围测试](green-tests.txt)、[类型](typecheck.txt)、[准备](test-prepare.json)。
- macOS arm64 真实打包 App、独立 HOME/userData、私有仅版本 CLI 夹具、合成持久历史，真实 CDP 悬停及点击，操作栏 opacity 0→1、命中实际按钮、矩形坐标不变，时间为原创建时间。复制通过隔离 renderer 的 writeText 接收器核对精确原文字（换行、尾部空格），不改变系统剪贴板，不声称原生系统剪贴板验收。编辑弹框确实预填原文，实际全选输入后确认，输入框值与持久草稿一致并获得页面焦点；原回合和回复未变化，无自动发送。取消、已有草稿明确替换、深色模式通过。18/18 断言，无 renderer errors、无模型 POST，两次隔离 App 正常退出 code 0。[结果](result.json)、[驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)、[包哈希](package.sha256)、[组件自检](package-smoke.json)。
- 初次后台驱动观察到 hover opacity 正确，但截图后旧命中方法未能定位动作，且隔离实例正常退出超时后仅针对其句柄清理；补实际移动到按钮坐标并核对命中、仅绑定测试目标的页面焦点模拟后复制和编辑打开成功。第二次全选未生效导致追加，复用此前验收用的 Chromium SelectAll 键盘命令并核对选区才输入，同一包哈希最终通过。保留 [首次失败](hover-driver-failure.json)、[第二次失败](selection-driver-failure.json)；后台 screenshot 未稳定保留瞬时 hover，悬停以实际计算值、命中及点击回执取证，非强制伪类截图。退出前恢复页面焦点模拟，不主张系统焦点/系统 IME 通过。
- [编辑弹框](editor.png)、[确认填回](filled.png)、[深色编辑弹框](dark-editor.png)。

本包同时保留 B12/B13/B14 三项待安装修复，尚未替换日常 App。
