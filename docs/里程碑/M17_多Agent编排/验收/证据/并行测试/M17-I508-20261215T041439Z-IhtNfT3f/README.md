# A059 原序位与恢复后的同成员等待

M17 R09/R33，A2.0 第 4、5 步的独立 I 对照。原 R496 异常现场未动。真实 SQLite、AgentStore 与成员准入，合成独立工作及可控排空证明。旧请求状态未知时 Z 和后到请求均不得预留。夹具核实排空后先请求后到项，仍须 Z 先领取并释放；原未知输入不可重发。此处后到项为独立请求，未验证原 Y 的系统续接。

另以受控序位冲突检验恢复。工作自身序位与成员总序位相反时，原实现仅检查存在性，仍准入并占预算。现按同一成员的待处理工作逐项核对两种顺序，冲突时双方均不准入，无关成员不受影响；恢复原序位后原请求可领取。未观察到 R496 原现场有此冲突，不能据此推断其根因。

[原失败及复验](fifo/attempt-001/result.json) 使用 NODE_OPTIONS=--no-experimental-webstorage 与 vitest run --no-cache。plan-service.test.ts 以 A059|A060|R33|FIFO|member queue|group question|stable member|earlier ready 筛选 20 项通过，命令另带不存在的 group-conversation.test.ts 未匹配文件。补用实际 BOT-06:|A005 preserves|A059/R33 筛选 4 项通过，含重复两项。specialist-preparation 与 work-launch 两文件 63 项通过。类型检查通过。原生收尾、同一任务的新授权续接和实际交付仍待验证。
