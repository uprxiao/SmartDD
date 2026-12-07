# B24 聊天 Markdown 中文加粗显示兼容

## 定位与实现

2026-12-07，用户反馈 D41-E 回复的两处双星原样显示。只读核对实际历史消息，原文是 `**功能开发：**独立架构师`、`**普通 Bug：**研发修复`（实际没有空格，并非全段 Markdown 未渲染）。本地已安装 markdown-it 14.1.0 以普通 text token 解析；结束标记后增加空格时能解析 strong。

`agent-markdown-cjk.ts` 在聊天实例的 inline emphasis 前，针对精确双星、明确中文标点和相邻 Unicode 字母数字补充原生开闭能力；不重写原文，不生成 HTML，仍由 native delimiter 配对和嵌套。其他实例、普通语法、链接目标、转义、反引号和围栏不变。同一双星标记的歧义组合仅按此次中文标点兼容规则解释，不承诺恢复所有非标准/歧义 Markdown。

## 基线与测试

- 分支 `feature/0.1.7-bugfix`，基线 HEAD `3e0a8121e`；候选源码（含测试）暂存 diff SHA256 `1c8c214b77a39b96613445017c80102853ab5bbf1af55f6b6529e1ae42c9be51`（`git diff --cached --binary -- src`）。
- 真实 macOS arm64 WillYou 0.1.7 trial 包：`release/mac-arm64/WillYou.app`，ASAR SHA256 `1a762a183d1a7aa785cfe40f8994d0f3610ca9dfa498c6ed84fdac5b66923063`。
- 三条组件红测在旧逻辑全部失败：原列表标签、流式追加后失去加粗、中英文混合标签。修复后通过；新解析器专项 43 项，另覆盖非 BMP 汉字（Electron V8 的 Unicode 结尾锚定差异已实测修正），普通/不完整语法、代码、转义、URL、表格与独立解析器。
- 相关 10 文件共 **270 个测试通过，0 失败、0 跳过**：聊天组件/时间线/图表、CJK 适配器、文件 Markdown 模型与内联计划、HTML 与数学隔离、共享数学语法。组件点击复制使用 clipboard mock，逐字断言原 Markdown；未占用系统剪贴板。
- `pnpm typecheck`、`pnpm package`；SQLite、PTY、语音桥、文件 broker、Office renderer、文件 watcher 自检通过。

## 真实 App 隔离验收

仅使用独立 HOME/userData、合成原生 Codex JSONL、真实宿主与界面操作；不使用线上模型、真实账号或日常 D41。CDP 驱动已完成语法与表达式预检。

| 判据 | 结果 |
| --- | --- |
| A1 未闭合加粗的真实流式片段 | 通过，字面保留。[截图](stream/A-partial-stream.png) |
| A2 后续流式补全、中文两处强标签、英文粗斜、表格、转义、行内/围栏代码、URL | 通过，中文标签加粗，代码及字面星号仍可读。[截图](stream/A2-live-stream.png) |
| A3 最终完成态，原文和复制入口 | 通过，snapshot 和停机 SQLite 原文一致，原生只有一轮。[截图](stream/A3-completed.png) |
| B 重启后从侧栏重新打开同一任务 | 通过，同一 item ID，不新增执行，标签仍正确加粗；原文 SHA256 `70f8042992ac6c570ddc06d183c944654efb7f032fca5a9508a8cb91681de4ed` 不变。[截图](stream/B-restarted-history.png) |

- [首个测试驱动异常](fixture-initial/result.json)：简化夹具缺 project_context MCP readiness，未进入原生回合，正常退出未确认，由驱动清理本次隔离进程。没有测试渲染结果，不记产品 FAIL。
- [第二轮 A1/A2/A3](stream/result.json)：恢复正确夹具契约后 3 项均通过。初次重启导航因过早点击未进入会话，保留原 timeout 与截图，不把该步计通过。两个隔离进程正常退出 0。
- [同一持久化任务 B 复验](stream/history-retry-result.json)：按实际导航稳定判据重新进入同一私有历史任务，B 通过、正常退出 0。三次成功验收的进程均无 renderer error。
- 驱动和源快照：`/private/tmp/willyou-cjk-markdown-driver-1lPjBv/`、运行目录 `/private/tmp/willyou-cjk-markdown-app-381Bbs/`。A 驱动快照 SHA256 `9bd5ae638bea99f6cae1adc7a71d572cb5581a18cf1712412cfc36faedb54bcb`；合成 Codex `28aef32d79f3021c632b056ca0778ad1fcfb5a49ac0f6a142269341d73bd067b`；内容夹具 `68f8037a85a1244880179b9f59fe017de58747f639fc631b670c1da692411d70`；历史复验驱动 `fef4149dc4f43c152a2a7d6b22fb517676e2c4c504ea467ba4951cbd2a9768ca`。

本轮 B24 定向修复 U/I 与 A 范围通过；没有实际线上模型请求、系统剪贴板或其他平台验收。不修改日常会话、数据库或业务逻辑；候选尚未安装／提交。
