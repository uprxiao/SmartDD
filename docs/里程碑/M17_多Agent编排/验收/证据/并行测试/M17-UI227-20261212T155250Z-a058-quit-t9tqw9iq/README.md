# UI227 · A058 原生正常退出保护

核对首轮退出的原进程、工作、队列和前台守卫。仅在原任务要求的正常退出确认框匹配并保持焦点时允许一次动作。原窗口失焦、目标数量错误或回执未知均停止。原 ChildProcess 的退出状态另验。

[实际结果](A058-QUIT/attempt-001/result.json) · [清理回执](A058-QUIT/attempt-001/cleanup.json) · [校验清单](A058-QUIT/attempt-001/manifest.json)
