# DEV32 B 独立本机探针验收

- 三版冻结源保留：原组 34（24绿、10红）＋实际补验3/3；刷新组44（40绿、4新红，原10全转绿）；最终只复验受影响 7/7 绿，runner exit0。原红、实际 stdout、test JSON、独立源和 trace 均保留。**这不是任何真实模型或产品资格证明。**
- 真正生产宿主/SQLite/ManagedContextController、实际生成的 stdio MCP 子进程、私有真实HTTP环回均被执行；只替换 ClaudeSdkInstance 为受控事件，不运行真实供应商/账号/外网/App。
- 原缺 native auto/raw/discontinuity/manual、错同一会话/turn/key/角色/模型/档位、未完成当前与必需全文读取、旧资料、unknown/失败收尾及配置失效均拒资格。实际先读→invalidate→旧效果拒→重新读取绿；自动初始发生且从未读时 truthful `invalidatedPriorRead=false`。
- 实际 SDK adapter 的 native init 先于 session 确认且每进程一次；补验按该合法顺序绿，不要求每轮重复init。安装SDK允许 compact_boundary 缺可选post_tokens；实际缺定量证据时按当前严格规则拒，不用伪造。
- 实际本机 relay generation→count_tokens→generation 记录 generation count 1→1→2；后 count 请求 null effort 不覆盖实际 generation proof。实际错误合成model在转发前拒绝。
- 实际 stdio MCP 仅3工具、确切本机授权POST、schema/错误一致；非对象参数原红修正后 -32602 不发HTTP。真实宿主 endpoint 前置无turn/错合成授权/verb/route、错误/旧/跳读及重复效果均拒，无真实权限扩大。
- 最终 `NativeProbeUnknownError` 区分缺原exit、unknown completion 与首个close失败后无确认；真实已知非0结束仍普通失败。九个 durable proof 内部互相关系不符均拒；实际存储状态由协调者另测。
- 原始102实际MCP子进程全部自然退出（100正常0，2预期缺token启动2）；独立查精确102 PID和11已知监听端口均不存在。无日常App或共享代码/索引变更。

详见 coverage-dev32-b.json 与 evidence-whitelist-dev32-b.json。
