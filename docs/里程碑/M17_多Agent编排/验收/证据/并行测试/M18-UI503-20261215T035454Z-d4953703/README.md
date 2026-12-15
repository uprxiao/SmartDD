# B043 预算到限后的待处理入口

M17 R31 与 M18 BOT-29。原先队列记录到限原因，但群筛选漏掉仍在等待的工作。新增按当前 Work、Run 和待派发记录核实的提示，显示已发行次数、上限及等待项数，沿用工作信息的预算编辑。只读展示不改变调度状态。仅预留占满不提示，明确增额后旧排队原因不再触发。

[结果及源码哈希](budget/attempt-001/result.json) 保留夹具修正、两项产品红测和复验。SQLite 集成使用受控原回合预算及真实准入判断，界面使用合成 RPC，验证筛选隔离和查看入口。运行 pnpm typecheck 及 NODE_OPTIONS=--no-experimental-webstorage node_modules/.bin/vitest run --no-cache src/main/core/bots/plan-service.test.ts src/renderer/features/bots/bots-workspace.test.tsx，定向筛选 B043|B061|R31:|A065/A066。完整两文件 227 通过，11 跳过。

未验证供应商额度异常或新打包 App。后续须重建主进程与渲染端，验证 W1 部分成果、W2 继续、明确处置及重开历史。正式状态保留部分。
