# M17 Claude 实际请求格式与独立复核状态

2026-12-10，macOS arm64，`feature/0.1.8`，基底 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。复用 ASAR `0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f`。正式状态见[联合执行账](../../../执行与缺陷记录.md#a20-正式联合执行账)。

## A005 负责人准备的请求格式

生产 HostTools 在实际准备任务上得到 28 项工具及准确输入 schema。复用同包的实际 CJS 经认证本机 broker 实测 `initialize` 与 `tools/list`，两份目录逐字段一致。独立原生资格 stdio 探针名单 3 项。实包桥使用私有传输夹具挂载已采集目录，未执行工具。 [生产目录及实包复验](A005/MCP目录/evidence.json) · [原包 transport](A005/MCP目录/prep-package-wire-observation.json)

用正式 Claude SDK 2.1.334 将两个新合成场景发到本机回环服务，3 项和 28 项均准确进入各自的实际 SDK 请求。首轮诊断缺少正式启动的 `ENABLE_TOOL_SEARCH=false`，SDK 多带一个工具，被原守卫拒绝；还原正式环境配置后，两组均收到受控完整流式终态。原守卫保持生效，未执行工具。实际请求均有顶层推理配置、会话内非空 `system` 消息及其中相同推理配置。原始请求仅存本机私有测试目录，归档保留哈希和字段形状。恢复冻结源码后，资格、配置及传输守卫 28 项回归通过。 [完整请求形状及关闭核对](A005/请求形状/wire-differential-summary.json) · [守卫回归](A005/请求形状/relay-regression.json)

13 条独立合成格式对照中，完整请求及移除 `thinking.display`、对应 beta、相同的内层 `output_config` 或迁移内层系统内容的 6 项均返回 HTTP 400。其余 7 项在简化骨架上验证了完整 3 项或 28 项工具目录，以及分别加入原生输出上限、上下文选项、beta 头、系统块与元数据、会话内消息时均返回 HTTP 200 并取得流式终态。具体失败组合或上游处理差异仍待定位，未改生产规则，也未重发原失败 Work。 [完整格式](A005/请求形状/display-wire-controls.json) · [内层配置](A005/请求形状/inline-wire-controls.json) · [目录对照](A005/请求形状/minimum-wire-controls.json) · [原生参数](A005/请求形状/native-controls-wire-controls.json) · [原生内容](A005/请求形状/native-content-wire-controls.json)

随后追加 8 条对照，3 条 HTTP 400 均准确指向 `messages.1.output_config`，5 条 HTTP 200 均有流式终态。一条仅去掉这份重复配置的请求，请求体哈希和 beta 配置相同，前一次返回 400，后一次返回 200。该字段是已明确出现的拒因，当前无法据此解释所有失败。累计 21 条对照中 12 条完成流式，9 条返回 400。两套工具目录又以真实 CLI 验证了 SDK 启动时传入 `effort`，两条回环测试通过，顶层原高档位保持，非空系统消息仍输出相同档位。隔离试验第一次因本机沙箱不允许监听回环而未启动 CLI，获准后两次 CLI 正常退出。未更改生产源码与原包。 [追加对照和启动试验](A005/请求形状/provider-follow-up.json)

## A033 环境阻塞与明确业务失败

两个独立 Work 在同一真实 Git 候选 `d33908e8878b04caaafc9e6b2e8555662d592c1a` 上用当前实包锁定的 Node 和本机内层运行器执行。两组真实作者自验通过。独立 QA 在缺少批准的候选前置文件时给出 `candidate-files-missing`，生产复核收据为 BLOCKED 且连续业务失败计数 0。另一个 Work 使用同 SHA 的实际独立业务断言，预期与真实输出不符后得到正式 FAIL，计数 1；试将真 FAIL 改报 BLOCKED 被拒，两组均为原作者 V1。实际运行器和 Git 为本机真实执行，角色动作使用受控夹具。 [两组生产判定与原收据](A033/README.md)

当前真实包从两个私有用户目录打开同候选的成果总览和原 V1 列表。两份受控载体的真实运行安全收尾未获核验，页面显示等待和交付不放行。首轮 BLOCKED 原件点击超时，保留截图和原 WAL／SHM。独立只读副本纳入 WAL 后核真实 BLOCKED 收据仍指向准确 V1，原文件摘要保持。FAIL 对照只做原 Work 与成果导航，保留实际可见状态。两个隔离进程和调试端口均已释放，均未取得正常退出码。真实 App 独立复核恢复及同版实际授权重审继续按原用例执行。 [原场景和两次界面证据](A033/evidence/manifest-FINAL.json) · [BLOCKED 原闭库独立核验](A033/协调者原闭库核对.json)

本轮新增正式整条通过为 0。
