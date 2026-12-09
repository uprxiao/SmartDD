# D34 / Claude Agent SDK 隔离前置实验

固定 CLI 2.1.334、仓库已锁定 Agent SDK 0.3.321。目标为既有 Model Hub claude-opus-5-5/high、DeepSeek deepseek-flash/max；不使用日常状态，隔离 HOME/CWD/CLAUDE_CONFIG_DIR，SDK 禁用全部工具、禁用外部 MCP/插件，写路径限本组私有根。凭据仅按原批准 Profile 的 env 传给子进程，不记录、不发布。用户授权此开发前技术验证，未改正式源码。

## 结果

- **两模型：均得到真实原生手动 compact 及同 active review turn 真实自动 compact，随后原生输出的业务判定正确。** 冻结角色规则/任务合同通过 systemPrompt preset claude_code append, snapshot:true 送达。前置 READY 不披露标记，PostCompact Summary 不含冻结角色/合同标记，压缩后的用户输入不重述角色。SDK SessionStart(source=compact) 返回新的当前动态工作 revision，随后真实业务判定使用该 revision。
- **恢复：** 同原 session 重新打开后的角色/合同仍有效；仅用 SDK SessionStart callback 未收到启动/恢复事件，初次恢复保留的是旧 compact 动态 revision，不应误称已刷新。接着分别使用 native inline flag settings 的命令型 SessionStart(matcher=resume) 从私有权威 fixture 获取新 revision，两模型都实际调用 hook、实际保有同原生 session、接受新 revision 并按合同返回。原生请求记录含旧和新动态 revision，模型选择新；真实宿主持久控制仍要绑定当前权威 revision，而不是仅相信模型。
- **实际请求依据：** 私有 native CLI JSONL 中的 api-request-shape 与 api-request 参数，和公开 assistant block 的 requestRef 关联；只导出摘要。每个 native request 记录中的 system block 包含完全相同的冻结 append（非仅 marker），model 和 effort 参数分别实际为 high/max。动态 hook revision 位于请求引用的 system-role message。此为 native 客户端请求准备记录和实际响应，不是远端线缆抓包、上游物理模型识别或模型认知证明。
- **失败历史：** 两次自动压缩样例均在早一条 FILLER 发生明确 too_few_groups，然后在下一条不同 REVIEW 实际自动压缩；失败未删除。Opus 存在原生连接重试通知，最终明确成功。宿主未重复发送不明结果任务。所有拥有的过程正常 code=0 回执。
- **边界：** 仅合成文本审查（检查数字不一致、正确冻结身份及任务合同、定点新上下文），工具为禁用状态，不冒充实际产品硬权限、工具前置门禁、文件读写或完整业务验收。固定低阈值仅本实验（auto compact window 100000，pct 8，有限 260 行填充）。费用仅 CLI 客户端估算；不是硬费用上限。后续正式驱动应保留原 M14 基础提示和项目/权限规则，不能把 SessionStart 当作权限或失败硬门禁，真实工具前置执行、失证与权限约束须单独核验。

## 复验入口

本组根须为指定隔离目录，且子目录不存在；脚本拒绝覆盖既有样本。需同一已批准 Model Hub 与 DeepSeek 凭据环境、同一 CLI/SDK 版本。原始 native transcript 留私有，不复制。

- node review-context-v1.mjs opus manual 为 Opus 手动样本；node review-context.mjs opus auto 为 Opus 自动样本；node review-context.mjs flash manual / flash auto 为另两样本。
- resume-fresh.mjs / resume-fresh-flash.mjs 为各自手动样本的独立恢复补证，配 resume-fresh-*-hook / resume-fresh-hook.mjs；前置已安全结束，脚本拒绝已有补证。
- audit-native.py <case> 仅从自己的 native transcript 提取请求摘要，不导出内容。
- aggregate.py 汇总事实并核 archive allowlist，拒绝文件中包含当前实际配置的凭据值；summary.json 为总账；archive-sha256.txt 列归档允许名单。其余目录和 private-home 均非交付物。

参考官方文档：[环境变量](https://code.claude.com/docs/en/env-vars)（CLAUDE_CODE_AUTO_COMPACT_WINDOW / CLAUDE_AUTOCOMPACT_PCT_OVERRIDE）；[Hooks](https://code.claude.com/docs/en/hooks)（SessionStart 源及 additionalContext、PostCompact 不是决策钩子）。本轮行为以固定本机真实 SDK/CLI 取证为准。
