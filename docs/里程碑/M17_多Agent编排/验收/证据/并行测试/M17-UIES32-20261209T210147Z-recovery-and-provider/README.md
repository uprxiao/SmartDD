# M17 Claude 准备回合与软件复核环境

2026-12-10，macOS arm64，`feature/0.1.8`，基底提交 `8acea80a7f27a85499dd20c9b18f88c815c0c067`。软件复核与取消对照使用已核的隔离实包 ASAR `0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f` 及同轮冻结源码。A2.0 状态见[联合执行账](../../../执行与缺陷记录.md#a20-正式联合执行账)。

## A005 负责人准备的原生请求

使用上轮真实 Claude CLI 捕获的合成工作准备请求。严格回环服务收到首个用户消息后的系统说明及内层 `output_config` 时复现 HTTP 400。生产修正限定为通过现有模型、角色、工具和档位守卫的生成请求，且消息精确匹配纯文本首条用户输入和一条纯文本系统说明，说明中的档位字段与请求顶层完全一致。保留说明、位置和缓存字段。历史消息、不同档位、其他字段与计数请求均按原字节对照。[原 400](A005/exact-upstream-red.txt) · [实际捕获及生产回环回归](A005/production-scope-green.txt)

单独的实际 Claude CLI 2.1.334 在隔离 HOME 用同一 28 项准备目录和合成短输入发出一个请求。候选修正下收到 HTTP 200、返回所选 Opus 模型、获得真实原生终态，无工具调用。CLI 正常退出 0。此证明覆盖转发与真实模型回合，实际负责人计划和 Work 验收仍依原合同核证。[真实模型回执](A005/live-preparation-tools/authorized-native-result.json) · [正常退出](A005/live-preparation-tools/authorized-native-closure.json)

主进程类型检查通过，Claude SDK、转发、Profile 启动和资格定向回归 70 项通过。新隔离包与上一包的 747 项编译产物对比，只变化主进程入口。包内固定原生资源摘要一致。构建输出正常完成六项冒烟，外层 zsh 包装因使用保留变量丢失退出码；按原实际生成包独立复验六项并取得退出 0。新 ASAR 为 `c1ddba18bf3a93c9ad9b15923782ce570024aa0d8bb46fd42bb6459c8e57f73a`。[测试摘要](A005/full-regression.json) · [构建与包验证](A005/package-verification.json)

新隔离包对应的正式宿主本次签出独立 Profile 资格，已有真实自动压缩、手动压缩和原生会话重开的回执。随后在新的合成文档项目中，经生产宿主实际发出一条准备回合。SDK 内三次请求均收到上游 Bedrock HTTP 400，原错误内容为 `ValidationException`，请求格式不合规，未再明确字段。真实准备回合终态为 failed。闭库核实一个 Work、一个准备任务和回合，零候选计划、正式预检、WorkRun、尝试或派发。宿主、CLI 和桥均已退出，SQLite 完整性通过，原回合未重发。实际 App 正常 Profile 凭据及完整文档流程仍待核。 [新包实际资格及原错误](A005/formal-host/current-work-witness.json) · [闭库核验](A005/formal-host/closed-physical-audit.json)

## A033 原第 4–5 步与同版复验授权

原 Work 的批准配方要求一份不在当前 Git 树的文件。同一 SHA 下两种环境均得到 `candidate-files-missing`。独立对照在同一 SHA 使用完整材料，默认外层环境得到实际 `sandbox-unavailable`，获准的实际生产隔离环境运行同一配方后两例均退出 0。快照不可写、原工作树不可读、临时目录可读写，Git 树保持。独立对照未登记到原 Work。[实测和原收据](A033/README.md) · [原件校验清单](A033/evidence/manifest.json)

现行质量层认可旧 `BLOCKED` 的同版条件，但生产宿主和当前原生运行时均拒绝 `verification-retry`。原 Work 当前没有正式准入或排空证明，测试中没有发新尝试。仍需用真实原 B 且已准确排空的同版尝试复验完整生产授权链。M18-B040 的同版解除阻塞场景与本项直接关联。[两次实际结果](A033/evidence/outcome-default.json) · [获准环境结果](A033/evidence/outcome-approved.json)

## A107 已输出后实际取消

当前包内固定 Node v24.24.0 在真实 macOS 隔离策略下，对同一冻结 Git 候选输出相同的合法报告。自然退出为 0、判定通过。确认候选仍在运行后取消，退出码为 null、判定 unknown，后续用例未发行。核到 PID 停止、原 Git 完整和私有目录清场。生产回执没有独立暴露实际信号。正式软件作者及独立 QA 的资格与环境绑定仍待。[执行摘要](A107/summary.json) · [实际结果](A107/observation.json) · [清场](A107/cleanup.json)
