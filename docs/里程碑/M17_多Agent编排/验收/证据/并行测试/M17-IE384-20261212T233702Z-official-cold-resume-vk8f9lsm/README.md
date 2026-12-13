# B020、B021、A002 · 首次同库续验的驱动错误

真实隔离 App 已打开原两个官方团队并核对其项目原件。在再次读取原问答前，驱动中后续局部变量遮蔽了先前的原回执变量，实际抛出初始化错误。没有发送新的目标或原问答。App 正常退出，核物理数据库与上轮同一 inode，完整性检查通过。使用保留的原失败与原库，修正变量名并核同一只读调用与边界。

[实际结果](official-cold-resume/attempt-001/result.json) · [清理回执](official-cold-resume/attempt-001/cleanup.json) · [校验清单](official-cold-resume/attempt-001/manifest.json)
