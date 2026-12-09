# D34 Antigravity 原生角色通道前置验证

本机 agy 1.5.14；正式目标 Antigravity·MH / gemini-4-neon / medium。三个独立合成文本样本分别使用新私有 HOME、工作目录和原生会话；既有会话环境凭据不输出/不落入交付。未修改日常 CLI 配置或生产文件。所有工具许可均拒绝；角色仅要求文本评审。没有发起任何实际外部业务动作。

## 事实

- 官方 [自定义 Agent 发现与选择](https://antigravity.google/docs/cli/commands/agents)、[定义格式](https://antigravity.google/docs/subagents?tab=cli) 和 [自定义角色说明](https://antigravity.google/blog/introducing-custom-agents) 给出私有配置中 Markdown agent 文件和系统提示词语义。本机帮助真实含 ACP `--agent`，以私有 HOME 的 `.gemini/config/agents/d34-reviewer/agent.md` 创建合成角色后，实际 `agy agents` 列出该名字（见 `run/agents-list.txt`）。
- 两个 ACP 新会话确切选择 Neon/medium。在 Model Hub 配置对应的 D19 传输 relay 私有副本旁路记录实际请求 JSON 的字段存在性、合成标记和摘要，仅传原请求字节，不归档请求体或凭据。不把改变传输的夹具当生产接线。两个实际样本中，3 个候选主请求包含冻结角色及合同标记于 Gemini `systemInstruction`，二者不存在于聊天 `contents`；另外 5 个辅助请求未包含该角色（不能作为实际业务动作回执）。
- 三个主请求均收到 relay 502，第二组确切记录运输 `ECONNRESET`；第一组另有一个辅助 HTTP200，非角色工作成功。两次 ACP warmup 均 120 秒没有有效模型/业务终态，正常停止本组进程，未执行后续压缩、恢复、重发原未知请求。事后测试同配置 origin HTTPS HEAD 曾 200；这并不证明模型生成链路已恢复。
- 在两组原进程结束后，以官方 headless 用独立新角色合同和 direct endpoint 验证另一条真实入口，不是重发 ACP 原请求。实际 init 报 Neon / d34-reviewer 及唯一会话；70 秒 CLI print timeout、exit 3、部分响应空、无成功 work result。没有以此认定 Neon 本身不可用，也没有继续发压缩或换模型。原 Native 进程均已离开其私有组。
- [官方 /compact](https://antigravity.google/docs/commands/compact) 说明 CLI 支持手动压缩与继续，但本轮 ACP 广播命令未列 compact；不能仅凭文档/命令存在宣称本机 ACP 支持真实同轮保续。[官方 CLI 1.5.15 更新说明](https://antigravity.google/docs/changelog?ide=vscode&tab=extensions) 提及扩展自动压缩阈值能力；本机仍为 1.5.14，本轮没有试验自动压缩阈值。没有安装更新、转路由或用 mock 冒充。

**结论：** 已有真实高优先级通道送达指令字段的证据；原生主请求未成功，压缩/续接行为未执行，不能作为受管 Bot 准入。用户 D33 的其他会话试用可用事实保留为用户报告，与本实验链路网络失败不矛盾。网络条件恢复且原操作状态可核后，使用全新样本补验。

## 证据和复验

- `summary.json`：从真实脱敏材料重算的判定；`run/evidence/`、`manual2/evidence/`、`cli/evidence/` 分开保留三个原样结果及进程收尾。
- `verify-agy-evidence.py`：离线重算本次结果；不读取私有运行数据库、日志、凭据或启动网络。
- `agy-context-probe-v1.py` / `relay-observer-v1.cjs` 为首次执行真实脚本；`agy-context-probe.py` / `relay-observer.cjs` 为上游错误分类与新合同样本版本；`agy-cli-probe.py` 为独立 direct CLI 实验脚本。新真实调用需授权、独立空私有根、已有配置环境和已验证 CLI；在私有根中把角色文件复制为 `run/home/.gemini/config/agents/d34-reviewer/agent.md` 并建立 `run/work`，脚本拒绝覆盖既有 evidence。首次需把 v1 文件复制为脚本预期主文件名；不在此归档目录直接建立私有 HOME 或调用。自动模式代码只是候选探针，未运行，不计结果。
- 真实权限隔离、正式宿主原生事件准入和业务作用边界均须后续工程及验收，未证明此驱动全部能力。
