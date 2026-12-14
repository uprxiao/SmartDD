# A021 与 A038 原双作者复核

2026-12-14 UTC 在 macOS arm64 上只读复核 A77 已关闭的原 SQLite 和实际 Git。R496 签包对应 `4d3e68b3e`，所核十一处生产文件中有十处与 R495 同字节，变化源是负责人资源判断。R496 本轮没有重开 A77，也没有调用模型或 Docker。 [结果](ordered-authors/attempt-001/result.json) · [收尾回执](ordered-authors/attempt-001/cleanup.json) · [摘要](ordered-authors/attempt-001/manifest.json)

A021 的两条原拒绝均创建零子任务。A77 的两位真实作者各自在独立工作副本修改 `state.mjs`。前票和专属集成工作副本对应同一 Git 提交 `7a879351`，各有不同的成果版本和独立审核回执。后票在 UTC 00:14:57.411 的物理工作副本观测时已使用该提交，原生回合在 00:15:39.462 开始。后票真实提交 `2f45eff5` 的父提交也一致。后票原生运行的安全关闭与准入释放未证，F1 第二种执行器仍待验。 [原拒绝](../M17-UI329-20261212T211928Z-replay-refusals-yvr9ug2z/README.md) · [当前 Git 准入](../M17-I494-20261214T124900Z-a021-original-git-admission/README.md)

A038 已核实旧基线成果在独立受控试次被宿主拒绝。F2 仍需要同一正式 Work 的真实作者、独立复核、集成和后票领取证据。两条用例保留部分通过，整条通过新增 0。 [受控旧基线拒绝](../M17-IS82-20261210T125151Z-git-successor-start/README.md) · [F2 运行环境](../M17-S491-20261214T120840Z-f2-docker-version/README.md)
