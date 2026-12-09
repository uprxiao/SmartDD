# Bot B0.12 · D41 共享原型验证（2026-12-07）

**验证层级：本地合成原型，非生产实现、实际 Agent/工具、真实 App 或正式 A1.12 验收。** 依据 M17 R0.26、M18 R0.23、T1.12、A1.12 和六岗配置 R0.3。源码仅 prototypes/m6-codex。原 5179 服务未停止；本轮使用同源码的独立 Vite loopback 127.0.0.1:5193、独立本地 headless Chromium（1440×900、DPR1，浅/深色）。工具版本、HEAD 见 [环境](logs/versions.txt)。未触及真实项目数据、账户、真实 Provider/权限、业务外部服务、Git 合并或部署。

| 检查 | 实际结果 | 回执 |
| --- | --- | --- |
| B0.12 新增合成模型 | 10/10，无跳过，含当版架构/双维、Bug OFF事实待核→NOT_REQUIRED、ON、自建团队、未知及跨 Work 活动槽队列 | [原输出](logs/model-b12.log.txt) |
| 定向含历史的模型回归 | 46/46，无跳过 | [原输出](logs/model-targeted.log.txt) |
| 本地全部原型 model unit test | 693/693，无跳过 | [原输出](logs/model-all.log.txt) |
| 本地无界面原型页面检查 | 14个截图/检查点全部实际通过，未产生 pageerror，未访问外网；不是用户真实 WillYou 浏览器/打包 App | [结果](ui-result.json)、[原输出](logs/headless-ui.log.txt) |
| Vite 构建 | exit 0；已有 large chunk/去除错误位置纯注释提示，未改依赖或构建策略 | [构建原输出](logs/vite-build.log.txt) |
| WillYou 内置浏览器 | 未能启动 MCP；未超越宿主限制或打开用户外部窗口 | [原错误](logs/willyou-browser-unavailable.txt) |

## 关键验证结论和截图

- [六岗模板](01-m17-six-role-library-dark.png)、[项目工作规则浅色](02-team-quality-rules-light.png)：当前默认预览不是旧八岗；指定具体项目实例和冻结规则；模型/effort 是目标。
- [OFF 当版事实待核](03-bug-off-before-qa.png)、[OFF 完成](04-bug-off-qa-and-delivery.png)：配置免审与当前合成事实核定不混，前期 NOT_EXECUTED，满足原复现/覆盖/当版修复自测后 NOT_REQUIRED，仍需当前 QA。
- [ON 指定合资格独立复核者](05-bug-on-review-binding.png)、[ON 合成评审后测试](06-bug-on-review-and-qa.png)：规则 R2 新 Work，旧 R1 仍保留原冻版；另一 Bot 与研发和 QA 不同。不是 D41 未执行的真实 ON 补验。
- [架构计划](07-architecture-plan.png)、[工程/业务两维](08-implementation-review-two-dimensions.png)、[当版质量门](09-architecture-completed-gates.png)、[成员](10-architecture-members.png)：同一独立责任者两种评审，依赖正确、当前任务/宿主 Gate 分计。模型断言缺绑定、作者自审、混合两维 PASS/FAIL、缺维度、QA 错目标、未通过返原作者和未知原尝试；无真实回执假定。
- [原 M14 右侧工作区](11-existing-right-workspace.png)：由成果打开本 Work 的样例文件；使用原右侧组件。
- [自建内容团队规则](12-custom-team-generic-rule.png)、[通用成果闭环](13-custom-team-generic-delivery.png)：自建团队不同成员、可配置文档责任 Bot 与独立复核 Bot，未触发软件门。真实完整自建跨业务落地仍待验。
- [旧 D32 路由](14-legacy-d32-route.png)：旧合成候选可显式历史回看，不替换当前 B0.12 条件规则。

## 可恢复基线与复验

- [源码 SHA256](source-sha256.txt) 与 [证据 SHA256](evidence-sha256.txt)，原 B0.11 两阶段说明已逐字备份；旧代码/夹具行为经显式历史参数、旧模型测试维护。正式文档基线为本轮工作区的新修订；不虚构尚未提交的 Git commit。
- 定向执行见 prototypes/m6-codex/AGENTS.md。全量：在该目录运行 node --test tests/*.test.mjs。页面检查使用 tests/team-b12-ui.mjs，环境项 B12_PREVIEW_URL（独立 loopback）、PLAYWRIGHT_MODULE（已有 playwright-core）、B12_CHROME（本机已装 Chrome）、B12_SCREENSHOTS（隔离输出目录）；脚本只允许本次 loopback origin，不连接外部资源。截图是自动化实际获得的原图。
- 保留中间红测：[模型预期断言错误](logs/intermediate-model-failed-assertion.log.txt)（返工后未执行节点为 stale 而不是 pending，修订断言为未派发、0尝试，非放宽门）；[原型合成 UI 选择器超时](logs/intermediate-ui-selector-timeout.log.txt)（复选标签含头像文字，调整为可定位的当前标签元素，原 11 检查点已完成，未把部分运行当 14 项通过）。另根据一致性检查修订普通 Bug OFF 的适用性展示：配置默认关闭不是当前流程已核不适用，需合成事实齐备才登记；最终截图和回归均为修订后结果。
- 正式仍待验：D41 部分项、真实 Provider/档位及完整方法加载、OS/文件 ACL 强制、多任务完整资源公平性及耐久恢复、真实版本/日志/计量证据、原生压缩及真实 App。不得将 B0.12 的合成 Node 模型、页面交互、截图或构建等同这些能力已开发或正式验收通过。
