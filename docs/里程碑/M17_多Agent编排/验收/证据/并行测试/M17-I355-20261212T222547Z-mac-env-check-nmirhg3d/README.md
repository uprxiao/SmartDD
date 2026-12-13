# 文档交接测试的独立启动检查

首次运行在创建测试目录前因环境参数校验中止。实测 macOS 为全新空环境额外设置了系统编码变量。控制程序只保留原命令指定的 PATH 与 LANG，核原驱动哈希，复跑原离线校验。未放宽原环境检查，未发业务请求。

[实际结果](A76-env/attempt-001/result.json) · [清理回执](A76-env/attempt-001/cleanup.json) · [校验清单](A76-env/attempt-001/manifest.json)
