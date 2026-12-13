# A045 · 旧结果通知在返工受理时退队

以与旧实包匹配的旧队列状态编写失败测试，验证上一次通知仍为 accepted。修复在新返工受理事务内核对原通知身份和实际执行记录，仅已证未发时退队。重复受理保持相同尝试，已有执行及终态历史保留。若新任务绑定失败，保留原通知与原尝试。委派、计划、交付回归和主进程类型检查均执行。

[实际结果](notice-rework/attempt-001/result.json) · [清理回执](notice-rework/attempt-001/cleanup.json) · [校验清单](notice-rework/attempt-001/manifest.json)
