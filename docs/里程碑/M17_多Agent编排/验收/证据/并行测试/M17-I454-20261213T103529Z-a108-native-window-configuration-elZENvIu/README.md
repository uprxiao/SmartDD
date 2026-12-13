# M17 A108 同模型第二档容量接线预检

Codex 配置参考正式定义 model_context_window。与签包本轮相同的 0.173.0 App Server 二次独立无认证启动，原 config/read 分别返回默认未设置和 300,000，均无压缩阈值配置、无推理。另对签包同摘要的 WillYou 私有登录守卫做离线调用：现行登录文件只接受明确文件存储键，加入 model_context_window 会失去资格，原冻结身份也不能继续使用，恢复原唯一键正向通过。真实推理回报的新容量仍未测到。

[Codex 配置参考](https://learn.chatgpt.com/docs/config-file/config-reference) · [App Server 配置读取](https://learn.chatgpt.com/docs/app-server#config-rpc-examples-for-app-settings)

[实际结果](a108-native-window-candidate-preflight/attempt-001/result.json) · [清理回执](a108-native-window-candidate-preflight/attempt-001/cleanup.json) · [校验清单](a108-native-window-candidate-preflight/attempt-001/manifest.json)
