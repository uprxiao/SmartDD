# M17/M18 DEV28–DEV28a：受管原生执行准入与精确模型恢复

- 日期：2026-12-08；`feature/0.1.8`，基础提交 `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`。本轮补齐获批 R1.0/T2.0/A2.0 中原有原生准入、精确模型档和所有在用受管会话的宿主门禁；未扩展产品范围。
- 可恢复输入：[`DEV28-source-manifest.json`](DEV28-source-manifest.json)、[`DEV28a-source-manifest.json`](DEV28a-source-manifest.json) 及对应 overlay；最终 318 份输入的清单 SHA-256 `4ee2d15e21e4a292f9669472467fdd527570776eb86f8cd54bcf091b607f01f7`。最终代码、试验包和在用工作区逐路径核对；无正式提交、发布或日常应用安装。包显示 0.1.7，属于开发隔离包。

## 已复现缺陷与实际实现

| 原生/宿主边界 | 原实现红测 | 修复与覆盖 |
|---|---|---|
| 文件、配置摘要和受管输入 | [4 条旧实现失败](DEV28-native-boundary/old-red/vitest.json) | `managed-launch.ts` 计算实际执行文件、选定模型/effort、物理目录、环境与启动配置摘要；宿主独立比较供应商凭证、实际最终桥参数、参数变异以及派发和受控作用前的当前状态。未接验真供应商时关闭准入；不把本地产物哈希当真实资格。直接输入、错误档位在发放和原生输入前被拒绝。 |
| 普通会话→Work 所有权 | [1 条旧实现失败](DEV28-native-boundary/ordinary-reuse-old-red/vitest.json) | 持久归属与具体运行绑定必须一致，拒绝把普通会话历史、控制、批准、整理或模型调整当作受管任务权限；所有权改变后复用 fail closed。 |
| Codex、Agy 原生设置 | [5 条红、1 条普通对照绿](DEV28-native-boundary/driver-old-red/vitest.json) | Codex 原生建／恢复线程显式逐项选择 model/effort，核对 ack，建线程时禁 provider model fallback；Agy 无受管默认档回退，开启或恢复不满足档位即拒绝。 |
| Claude SDK | [1 条红](DEV28-native-boundary/claude-old-red/vitest.json) | 受管模式不继承普通模式危险的权限跳过选项；精确模型与档位检查先于 SDK 改动和输入。受管验证仍是模拟 SDK，没有真实供应商执行或 OS ACL 证明。 |

旧实现精确重放共 11 条产品红测，保留原始断言、日志与夹具；初步源码 DEV28 的 [16 条窄测](DEV28-narrow-initial/vitest.json) 通过，另有 [夹具类型缺项红](DEV28-types-initial/node.txt)（`ResolvedLaunch.extraArgs`），在 DEV28a 修正。

## 最终可复验结果

- 最终 DEV28a [Node/Web 类型](DEV28a-types/) 均通过。[22 份软件回归](DEV28a-targeted/vitest.json)：716 通过、0 失败、5 条需明确环境的默认 skip。按各自原用例逐一补验，[4 条实际 Agy 本地回环](DEV28a-real-agy-loopback/vitest.json) 和 [P3 墙钟等待原测试](DEV28a-long-fifo/vitest.json) 均通过，合计选定的 721 个不重复软件子测试全绿。P3 在真正时间等待 61060ms 后剩余执行预算 59999ms、实际作用一次；该条是普通能力调度夹具，并不替代真实受管 Work 压力、专业链路或全仓回归。
- [Codex 本机原生 0.173.0 schema 与请求回执](DEV28-native-boundary/codex-local-schema/probe-selection-result.json)：独立无账号 HOME、本地虚拟供应商配置、未发送 `turn/start` 或任何真实模型请求。真实 thread/start 返回 `fixture-exact-model/high`；首次空 rollout 恢复未成功；在另外的私有夹具用合成非执行历史物化 rollout 后，[实际同 ID thread/resume](DEV28-native-boundary/codex-local-schema/history-fixture/probe-selection-result.json) 返回原 `01a252b5-64fd-7fe3-9899-e5aed067276e` 和相同模型／high。前者红没有改写，后者只能证明本机原生设置与合成历史恢复的局部契约，不是真实任务、自动压缩或专业端到端验收。
- [实际 Agy 1.5.24 的新增私有回环探针](DEV28a-agy-managed-local-retry/observation.json)：两个实际业务请求的模型均为 `gemini-4-neon`、`thinkingLevel=MEDIUM`，含相同静态角色摘要，原生会话 ID 保持一致 `dfdbf643-4dec-486e-80fc-3e71f1bd8baf`；错误档位未产生新的业务输入。原先[真实请求已经出现但探针分类红](DEV28a-agy-managed-local/observation.json)，修正方法为显式检查全部 user markers、区分业务和原生旁路调用，原生产输入未变、仅私有测试尾追加。另真实观察到原生标题生成请求使用 `gemini-3.1-flash-lite-preview`（不包含受管角色，使用合成密钥、本地回环）。因此不能宣称该原生进程只调用了目标模型；实际供应商资格必须覆盖或禁止旁路调用，并计入真实权限和预算。独立补充 1 个新探针通过，不计入上述 721 既有子测试或 187 条正式用例。
- [实际 macOS ARM64 试验包](DEV28a-postbuild.json) 构建与 6 项原生 smoke 通过；`app.asar` SHA-256 `4b61f7893ba423303b72b1f34232471109ce7a735170bd160bc19f6344f22d2d`，主程序及原生资源哈希另见 [packaged-binaries-sha256.json](packaged-binaries-sha256.json)。[真实页面新安装种子及同隔离根重启](DEV28a-app-final/result.json)：6 角色、1 团队模板、27 份完整方法均稳定且全部包内容校验通过；页面截屏 [Bot](DEV28a-app-final/official-bots.png)、[Team](DEV28a-app-final/official-team.png)、[方法](DEV28a-app-final/official-methods.png)；没有创建项目、任务、Work、个人配置/密钥。两次真实原始子进程均 code=0/signal=null，没有 rendererErrors；第二次正常退出时检查连接先丢失，保留该错误，原句柄独立观察确认正常退出。[关闭后只读数据库及进程核对](DEV28a-app-final/post-data-check.json) 无两 PID 残留、无 WAL/SHM、外键错误为空，13 类业务、Profile、Secret 表全为 0。

## 验收边界

- 以上是正式软件实现的 U/I 与可实际本地观测的原生或打包 App 局部证据。**没有真实登录、没有真实供应商模型费用或网络调用，没有实际专业角色协作、真实模型自动压缩、实际硬隔离和真实权限/费用全链证明。** 生产真实 `QualifiedNativeRuntime` 供应商未接入；无真实合格能力时保持明确拒绝。不得将任何夹具等同产品级供应商验真。
- 按 M17/M18 唯一权威 187 条账逐条更新证据，技术子测试不计作额外的正式通过。保留原有其他层缺项、真实外部验证、B035/B036/A047 等待；不开启发布。
- [`manifest.json`](manifest.json) 为本轮白名单适合入库的原始证据及输入哈希；无被隔离 HOME、原始数据库、凭据或安装包。部分 `.log` 以 `.log.txt` 保存，原生生成的 `codex-local-schema/out/v2` 六份 Schema 以 `codex-local-schema/generated-schema/v2` 原样入库，以符合仓库忽略规则，字节不变。
