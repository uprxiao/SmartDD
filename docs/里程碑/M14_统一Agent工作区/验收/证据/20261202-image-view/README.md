# 2026-12-02 B05：Codex 查看图片时间线

基线 `3cb284d4a58d5284e0739990adb73bc3b03e5256`，分支 `feature/0.1.7-bugfix`；macOS 26.6.1 arm64，WillYou 0.1.7，Electron 42.11.14，真实 Codex 0.171.0。生产及原型源码增量 SHA-256 `038c0fa8ec63b6ce7d2c10ee2c2b20b9d890162f98cdedc25b396d645fdf7654`，逐文件清单见 [source.sha256](source.sha256)。全部实包尝试使用同一 app.asar SHA-256 `da52409999383286005e222f5a12c84cab1c4bcf0f9e99da27e8ffcf15abd5b4`；包内 process-identity SHA-256 `5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080`。

## 根因与改动

2026-12-02 16:43:20 日常实例的原生日志连续完成了四个 `ImageView` 条目；主进程旧投影缺失 `imageView`，因未知类型去重只保存了第一个黄色提示。真实任务后续仍正常执行。修复保留每个原生 ID 及路径，以既有文件工作类型展示，单独汇总图片次数；旧提示只在渲染时中性化，不迁移或补造历史内容。未知的其它原生类型仍告警。

## 真实 App 验收

独立 HOME／CLI HOME／userData、合成项目和两张 64×64 PNG。确定性本机 Responses 夹具使用原生 `view_image`，不连接真实账号。后台 CDP 绑定测试包、独立 PID／目录及目标，副屏 1440×900；通过真实页面输入、提交、展开过程及切换主题，IPC、数据库、原生日志仅供观察。历史对照条目在隔离 App 正常退出后作为合成旧库夹具准备，未修改实际新图片条目。16/16 最终断言通过，3 次本机模型请求；两次正式实包进程正常退出 code 0，无 renderer exception 或模型夹具错误。

| 验收项 | 实际结果 |
| --- | --- |
| 活跃回合 | 原生工具成功返回两张 PNG 的图像输入；两项完成记录 ID 独立，路径按原生回执保存，未出现未知类型提示。模型在后续回复等待期间回合仍在工作。 |
| 展开 | 正常灰色工作行「查看了 2 张图片」，分别展开可见完整中文路径；界面不重新读图。 |
| 回合终态及恢复 | 最终回复正常显示，工作组折叠。原生 rollout 中确认两个不同 ID 的 ImageView 完成项；重启同一隔离库后条目 ID 和路径未改变。 |
| 旧记录及对照 | 模拟旧版实际结构的 imageView 提示显示中性记录，说明旧版未保存路径与次数；原始持久 payload 保留。其它未知类型仍保留黄色告警。 |
| 主题 | 浅色活动过程与深色历史记录均核对实际界面。 |

截图：[实时查看](01-running.png)、[深色历史与未知类型对照](02-dark-history.png)。[最终机器结果](result.json)，SHA-256 `285a34b8372327bd55564aebc4c853b5854e07d3e206363b90dd06cf4507d9d4`。实测驱动：[实时阶段](driver-live.snapshot.mjs)、[历史首次复验](driver-history-first.snapshot.mjs)、[历史最终复验](driver-history-final.snapshot.mjs)，均执行 node --check 及 CDP 字符串预检，动态表达式由实际调用验证。保留[首次原生日志 URI 比对失败](initial-result.json)和[历史首次启动探针超时](history-startup-result.json)。

## 范围测试和复验

- 新增投影／分组／界面 3 条红测在旧实现分别失败于误报、错误分类、缺少图片工作记录；修复后 3/3 通过。原型新增一条场景用例先红后绿。
- 主进程 Agent 模块 32 文件：498 通过、14 既有条件跳过、0 失败；独立冻结前端 Agent Task 模块 10 文件：181/181 通过；独立原型：M14 36、M9 297、Parity 5、M13 57，共 395/395 通过。前端冻结增量 SHA-256 与本轮源码增量一致，前后源清单核对通过。覆盖真实格式仅完成事件、连续四项、同 ID 起止、缺失／异常路径、失败／拒绝、普通工具分组、历史提示及其它未知告警。
- `pnpm test:prepare`、`pnpm typecheck`、`pnpm package` 及包内 SQLite、PTY、voice、file broker、Office、watcher 自检通过。
- 实包夹具初次使用动态端口不符合 Magpie 已验证预设；第二次的合成模型未声明支持 image，原生明确拒绝查看。依源代码与原生失败回执修正为对应本机预设及图片输入能力，未修改产品代码，复用相同包。第二次失败时正常退出等候超时，隔离测试进程由原句柄清理；不将其记为通过。
- 实际两次工具查看及 UI 验收通过后，驱动在比较原生日志时误把 URI 与 app-server 解码路径当同一种表示。保留原失败，使用 `fileURLToPath` 对原始回执验证同两张图，继续用原持久库。第一次重开时启动 CDP 探针超时，未进入历史页面（原因未证实）；库完整性、外键及回合终态核对正常，保留失败记录，在恢复原回环夹具后重新打开同库通过，不重复生成或插入历史。最终正常退出。
- 本次不代表全量单测、其它平台或系统层专项验收。

原始证据根：`/private/tmp/willyou-image-view-20261202-H8NafN/`。含 red-vitest.log、red-prototype.log、green-targeted.log、green-main.log、qa-renderer、qa-prototype、typecheck.log、package.log、preflight.log、初始夹具错误及所有实包结果。日常任务日志、账号与数据库均未入库。

## 同批最终合并包复验

用户继续反馈 Model Hub Claude 推理强度未显示，B05 没有单独装机。本批最终合并包 app.asar SHA-256 为 `bc0e31866961eb5f24e05a15c3561f001242deaaa1ce7a0f88fdc291363d4bb0`；重新完整执行两张图片真实查看、同库重开及旧提示对照，16/16 通过，两次正常退出；证据见 [B06 最终合并包](../20261202-model-hub-claude-effort/README.md)。
