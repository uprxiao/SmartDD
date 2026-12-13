# A028 原读取回执与实际提交工具名分开判断

同原 Task、运行及回合，只读精确查询真实原始记录。旧判断命中 38 条返回文本，实际调用只有 12 次上下文读取和 52 次输入读取，零次成果提交。改为逐条解析实际调用名，保留原回合和命令证明。两个直接／带前缀的真实提交名及三个无效形状均使漏交判定拒绝。

此项修正限测试观察程序。原 Git 候选、原数据库和原模型回执保留；未重发工作。

[实际结果](F4-A72-ORIGINAL-SUPPLEMENT/attempt-001/result.json) · [清理回执](F4-A72-ORIGINAL-SUPPLEMENT/attempt-001/cleanup.json) · [校验清单](F4-A72-ORIGINAL-SUPPLEMENT/attempt-001/manifest.json)
