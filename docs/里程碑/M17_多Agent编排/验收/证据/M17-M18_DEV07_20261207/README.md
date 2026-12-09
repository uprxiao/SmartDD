# DEV-07 · M17/M18 首轮正式逐条验收、业务红及复验（2026-12-07 至 08）

依据 [R1.0/T2.0/A2.0 联合开发基线](../../../开发基线与实施记录.md)，分支 `feature/0.1.8` / 未提交的生产候选，HEAD `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`。macOS arm64 / Electron 42.11.14；开发前 D41/D42 不计正式通过。本人前置放最后。本目录只保存本轮私有测试源、日志、结果、截图及哈希，不复制测试数据库、HOME、凭据或应用包。

## 两个可追溯构建

| 版本 | 源快照和实际构建 | 真实 App 结果 |
| --- | --- | --- |
| DEV06 首包 | [226 改动及 19 核准角色源](initial/DEV06-final-source-manifest.json)；[原生构建/6 项组件 smoke 通过](initial/DEV06-package-build.txt)，app.asar SHA-256 `420922c543168c36c9e499d2242fc97dfff557ecc0f2ba32b7748922b590c65a` | [第一次操作与原红](initial/DEV07-app-2/result.json)、[相同包配置复验](initial/DEV07-app-3/result.json)。独立新库六岗/一个模板/27 完整方法、配置与 Work 草案、原生未证拒绝、真实用户团队记忆及重开；第一次输入选择为驱动错误，复验同判据。 |
| DEV07 缺陷修正版 | [237 改动及 19 角色源](retest/DEV07-fixes-source-manifest.json)，SHA-256 `af8522ba4bcb99aa42650981f16ceba3c74265cf33e96f61f68d37c628a0a295`；[构建输入复核](retest/DEV07-package-overlay.json)、[构建与 6 项 smoke 通过](retest/DEV07-package-build.txt)，app.asar SHA-256 `5573bda7a057ab5090a76b42efb024193ea3d2cd5089502230f645f1c7c7ad9a` | [真实 E 执行](retest/DEV07-app-4/result.json)：9 个观测子项绿，5 个原生下拉选择交互未取得实际值。六次各自正常退出 code 0、无 renderer exception。新库账号/供应商/配置/secret/op/Work 均为零；两次正常重启稳定，损坏完整包真实显示无效且其它 26 个仍在。不是 9 条正式用例通过。 |

两个包皆在同一私有根 `/private/tmp/willyou-bot-development.g3HVpS` 的独立发布目录，真实包用私有 HOME 和 userData 启动，每次核 PID、可执行程序和窗口，不连接日常 App 或模型。使用 CDP 真 UI 输入，只读 IPC/SQLite 用于断言，项目创建仅为明确测试前置。初包构建曾遇 Python 版本、缺锁定 M9 资源、离线 Corepack 缓存和隔离内核签名限制，原因与恢复日志见 initial；没有改锁或降低 App 原生 sandbox。[下拉诊断原红](retest/DEV07-app-select-diagnostic/result.json) 与 [同包重核](retest/DEV07-app-select-diagnostic-2/result.json) 表明 DOM 确有焦点和目标选项，但 macOS 原生下拉未接受 CDP 键盘选择；无业务保存，不把驱动限制写成业务失败。原生交互后续用精确 PID 前台守卫补验，不能改 DOM 值。

## 独立执行账

- [初次 A 组 12 条纯 U/I](initial/A/formal-a-results.md)（31 定向子测试 30 绿 1 结构红）。[初次 B 组 23 条](initial/B/coverage-final.md)（118 定向子测试 108 绿 9 红 1 既有 opt-in 未执行），并查生产种子/方法包、真实数据、合成有效原生身份，以及真实 Renderer/IPC。
- 修正首批实际缺陷：官方种子集合原子登记；第四独立 Driver 显式权限声明不再落入厂商固定表；团队复制与 AI 草稿入口（仍需真实供应商）；工作类型/模型筛选、同名实例辨识、具体复核/默认角色、成员归档、旧 Work 冻结成员配置。生产范围及原版代码清单见上表。
- [全组 A 405 项](retest/regression/A/result.json) 404 绿 1 夹具等待真实 option 原红，[同断言复验](retest/B/original-filter-race/result.json) 1/1；[全组 B 408 项](retest/regression/B/result.json) 402 绿 1 夹具读取公开 RunHandle 而非真实 ActiveRun 的原红、5 原生 opt-in 未执行，[原真实第四 Driver + 原键专项](retest/A/A094-replay/result.json) 及 [unknown 专项](retest/A/A094-unknown/result.json) 已复验。没有把夹具改动冒充产品修复。
- [M17 A001–A019/A094 分层复验](retest/A/formal-a-fixes-results.md)：18 唯一用例，本地完整结构 A094 通过，16 部分，A018 阻塞；A012/A013 原本地合同通过维持、不重复计数。原 A019 列表顺序夹具修正后独立复验绿。
- [M18 原十项复验逐条](retest/B/retests-coverage.md)：均获针对性 U/I 绿证；真实 AI 供应商、原生、E/S 缺项不提升。AI 草稿由真实生产解析处理受控 transport，未发供应商模型。
- [M18 B020–B030 实际补验](retest/B/B020-B030-coverage.md)：发现群消息/短目标、终结拒绝诊断、结果门状态/被拒计划诊断、原尝试时间线及历史切换、运行群后续输入等七项用例的实际业务缺陷，另有原任务身份/唯一受理等正向事实。保持原红，后续生产修正基线 DEV08 再验。

原件清单：[首轮 161 件](initial-manifest.json)（SHA-256 `d036b88b0e7a36d9cad76c11c0a67e0eaf4b095f624e1d9cb39e1aa8755b9eb5`），[复验 194 件](retest-manifest.json)（SHA-256 `bec115fb492171ba31709a548f69f0d0167b65d90573a87a71546994f3f9fb25`）。所有原始报告以实际层级和范围为准；用例总数仍为 M17 108、M18 79，不累计子测试为正式用例数。真实原生 ACL、模型/方法加载、自然自动压缩、实际专业协作、同原任务的真实返工/恢复、其他 E/S 及所有需本人前置仍未完成。

- 证据打包修订：20 份原日志仅在入库副本改为 .txt 扩展名以遵循仓库忽略规则，字节/原 SHA 不变，原路径清单 [initial-manifest-original-paths.json](initial-manifest-original-paths.json) SHA b7d8a123c766830fc02342ea758a70d8da079c23803fb8c8484a4858d9a2302b。

- 证据打包修订：12 份原日志仅在入库副本改为 .txt 扩展名以遵循仓库忽略规则，字节/原 SHA 不变，原路径清单 [retest-manifest-original-paths.json](retest-manifest-original-paths.json) SHA ca215af1cc94546c2e8e1f69662dc80c6ecba43b788e33180317b503c7d5ad24。
