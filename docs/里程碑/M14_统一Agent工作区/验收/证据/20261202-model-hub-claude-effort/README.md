# 2026-12-02 B06：Model Hub Claude 推理强度缺失

基线 `3cb284d4a58d5284e0739990adb73bc3b03e5256`，分支 `feature/0.1.7-bugfix`，同时包含 B05 图片查看修复。macOS 26.6.1 arm64，WillYou 0.1.7，Electron 42.11.14，Claude Code 2.1.332，Codex 0.171.0。最终合并包 app.asar SHA-256 `bc0e31866961eb5f24e05a15c3561f001242deaaa1ce7a0f88fdc291363d4bb0`。完整受影响源文件及测试清单：[source.sha256](source.sha256)。

## 根因

日常实例所选 CC·MH 的已存 Model Hub 目录中，`claude-sonnet-5-5`、`claude-opus-5-5`、`claude-haiku-5-5`、`claude-fable-5-2` 都是 Claude 协议已验证可用、未下线的模型，规范内置 Anthropic 地址未变；四个均未保存 `claude` effort 声明。原共享选项仅认该声明，任务菜单显示「由供应商决定」，实际派发也会跳过选择。参照 [Anthropic Effort 官方模型能力（2026-12-02 核对）](https://platform.claude.com/docs/en/build-with-claude/effort)，这四个确切型号支持 low、medium、high、xhigh、max。补齐规则仅适用于上述已验证的规范 Model Hub 路由和精确型号，不向未知模型/其他网关推广，不擅自改变默认。供应商明确档位或明确不支持优先；目录解析保留空声明，规范共用目录优先按 Anthropic 解析。未使用日常密钥或请求真实网关，不把本地传输验收声称为所有上游网关档位的远端验证。

## 最终实包／真实原生验收

| 范围 | 实际结果 |
| --- | --- |
| 任务选择器（A） | 四个模型各显示默认、低、中等、高、更高、最高。Opus 更高、Sonnet 高、Haiku 低、Fable 最高分别选中并保存；切回 Opus 恢复原选项，点默认清除选定档。浅／深色核对，声明子集和未知型号显示原有对照。 |
| 首页、持久化（A） | 首页使用同一五档且选择不影响既有任务；关闭菜单及切主题后原任务显示中等。退出后 SQLite 验证每模型保存的独立档位。实包 24/24 断言通过，两次进程正常退出 code 0，无 renderer exception。 |
| 请求和恢复（I） | 真实 Claude Code 在隔离 HOME 和合成目录通过同一个 `providerModelOptions`、AgentTaskService、AgentRunService、Claude SDK 发到本机 Messages。实测六个请求依次为 Opus medium、Sonnet xhigh、Haiku low、Fable max、Opus high、恢复同原生会话后的 Opus high；六轮均完成，无跳过档位/错误；另有三个非流式原生模型验证请求。 |
| B05 组合回归（A） | 此同一最终包内重新执行真实 Codex 两次合成图查看及历史兼容，16/16 断言通过、3 次本机 Responses 请求，两次 App 正常退出。 |

真实 UI 使用独立 HOME／CLI HOME／userData、无钥匙合成目录和离线已验证状态作为前置（首次空白 App 正常退出后仅在私有库准备数据），不是模拟按钮或替代被验收交互；后台 CDP 按身份绑定副屏 1440×900 的真实控件点击，读取快照与磁盘核对。未提交真实模型提示。原生 I 层另用合成回环 Messages 真实执行 CLI，隔离环境、无外部模型收费。所有实包均为上述最终哈希。

截图：[Opus 默认](01-opus-default.png)、[更高已选](02-opus-xhigh.png)、[未知型号](03-unknown.png)、[深色已记忆](04-dark-remembered.png)、[首页](05-home.png)、[组合包实时图片](image-view-final-running.png)、[组合包历史](image-view-final-history.png)。

结果：[UI](ui-result.json)、[真实原生请求](native-effort-result.json)、[B05 最终包复验](image-view-final.json)。冻结驱动 [UI](ui-driver.snapshot.mjs)、[B05](image-view-final-driver.snapshot.mjs)，均通过 `node --check` 和 CDP 字符串预检；原生 I 层源码为 `src/main/core/agent/model-hub-claude-effort.integration.test.ts`（WY_MODEL_HUB_EFFORT_LOOPBACK=1）。完整文件哈希及本地原件路径见下文。

## 范围回归与已保留的失败路径

- 新增四条核心 red（共享选项、目录解析、真实派发逻辑、菜单组件）和一条原型红测准确复现旧行为；核心修复后绿测 5/5（含负例）。新增目录拒绝持久化回归通过。
- 独立后端冻结 AI／Agent／计划任务及共享模型选项：76 文件，984 通过、17 按 opt-in 默认跳过。Gemini 本机回环的初次沙箱 EPERM 已用授权隔离复验 3/3，计入 984；其中新增 opt-in 真实 Claude I 测试随后单独执行通过，故剩余 16 条未运行。前端及共享调用范围 22 文件、351 通过，包含两轮新增回归；共享原型 M14 37／M9 297／Parity 5／M13 57，共 396 通过。三组存在共享测试，不相加作用户问题计数。
- 类型检查、`pnpm test:prepare`、`pnpm package`、包内 SQLite、PTY、voice、file broker、Office、watcher 自检通过。
- 原生 I 夹具首次希望所有 Messages 都是 SSE，Claude 切模型实际另发非流式验证，错误为缺少 JSON usage；保留失败，修正夹具响应契约后六轮全部通过（不修改原生驱动生产功能）。[原失败](native-effort-fixture-failure.json)。
- 实包首轮在添加不需要的合成 Key 时隔离 safeStorage 正常拒绝；本项 UI 只验选项与保存，无 Key 也可准备已验证目录，移除多余凭据，使用同一包复验通过。未绕过安全存储规则。[夹具原失败](ui-safe-storage-fixture-failure.json)。
- 原型／范围测试均从冻结基线执行；实际收到后续更新的唯一额外文件是本机 opt-in native 测试夹具，其最终版另执行且类型检查通过。生产文件与冻结范围一致。仅验证 macOS arm64 和本轮受影响模块，不声称全量测试／其它平台、真实 Model Hub 外部服务已验收。

原始证据根：`/private/tmp/willyou-claude-effort-20261202-vYgLSj/`（red、green、qa-backend、qa-renderer、native-effort、typecheck-final、package、preflight、首次失败、UI 实包及 image-view-final 实包）。合并包和日常旧包分别按 app.asar 核验后才允许替换。未包含日常用户库、模型账号或密钥。

最终清单 SHA-256：
- source.sha256：`eddf97f83a34edf2d01cfead915fd63496b9f4b881acdec5dcce7087529253cf`
- ui-result.json：`0628fb7522b9c3a3295b1ba71cb350111ddc04088eb5895f2eb16f672a52de2e`
- native-effort-result.json：`f6417e461a2f62e870b813f0900257cb51f4c7bf952652cb7e600cf0ba4e2dff`
- image-view-final.json：`60aa870e5ff27e46c63cdfd5f324e09b2a79e9101618f55ac4ae62bf8b868279`
- 最终包 native/willyou-process-identity：`5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080`
