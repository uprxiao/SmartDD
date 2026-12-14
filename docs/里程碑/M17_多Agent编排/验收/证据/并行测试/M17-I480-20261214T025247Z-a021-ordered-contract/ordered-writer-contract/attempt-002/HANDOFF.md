# A021 有序同路径接力 · R480 离线交接

已准备新的私有 Git 仓库，并通过 R480 离线预检。复跑无需重新建立项目或启动 App。

```sh
node /private/tmp/willyou-a021-r480-ready.xx811qd3/preflight.mjs --offline
```

预检输出包括签名包、ASAR 内实际编译文件和导入清单、与旧源已经分离的当前冻结生产输入、两个原拒绝诊断、新 Git 种子和固定 Node 配方。第一次完整验收预检的简明结果在 preflight-verified.json，逐次原件在 offline-* 子目录。

## 复用与本轮实证

- 从原 I362 清单逐文件校验后复用种子、计划、复核、范围和真实页面驱动的观察组件。修改限于此私有目录的新根、当前包绑定和第 4 步的原写者安全收尾取证。新 Git 的普通说明文件有独立暂存、未暂存和未跟踪对照；原登记 HEAD、暂存索引和目录/文件物理身份都有先验核验值。
- 只读重新运行原 Step 4 审计，60 份历史原件及原闭库范围可复用。A77 前票已通过，B2 对真实集成 7a879351… 的当前独审安全释放后才出现 C 第一次派发。登记根原 HEAD 为 ea6418c9…。C 在获准基线真实提交 2f45eff5… 且 AC2 通过。旧源的原 App 已物理停止；历史库依然有一个 claimed 和一个 queued。缺同一个原 worker 的持久化关闭和释放，不能补写旧回执或重发旧键。
- A73 两个真实反例的无 Run、无尝试和无 child receipt 原件保留。用 R480 生产的计划解析和校验器，对 A76 已存的同一真实输入离线复验，原无序写入 write-overlap 与范围外路径 schema-invalid 各逐字一致。这次重验没有从 App 再提交反例。
- 用 R480 自带固定 Node 验本地合成 fixture：初始状态红、首票初始阶段绿、后票在正确继承后绿，后票错基线和未修改两项均红。R480 真实验证配方绑定器检查 4 项正向和 4 项错版本、目标、角色或运行时负向。新的关闭及第二执行器观察守卫有正反控制，输入是合成的。
- R480 的真签名借用 A101 的同一绑定；额外核实际主进程及渲染资源的 20/731 条哈希和 42 项无未解析导入。A77 旧 owner 只配置一个 Codex Profile。其旧包校验也依赖 A77 manifest 中的嵌入输出，R480 使用独立 rebuilt-asar.json 和 audit-entries.json。只更换旧 owner 的包路径、构建号或 manifest SHA 不足。该目录不提供现成的 live owner 命令。

## 下一次真实执行的最小接线

1. 由协调者使用新的独立 App 及精确当前 R480 签名，沿产品正常入口取得 Codex 读写者当前资格、第二个获准原生执行器的当前读取资格。保留 A/C 两个不同 Codex 稳定成员。可让同 Work 的首审 B 或首轮集成审核 B2 实际运行已获准 Claude SDK。当前未取得这个第二执行器配置或资格。旧 app、旧资格、双 Codex 和回环均不能填该栏。
2. 使用本目录 scenario.mjs、actual-plan-contract.mjs 和已封存 formal-project。正式计划保持两位作者对 state.mjs 的精确写范围、前后票依赖、每份当前集成与专业独审。按真实页面确认、预检和受理。原失败反例可用既有 A73 真实原件及当前 R480 拒绝重验；原范围若需要额外 F1 项目/普通任务对照，使用已批准该轮的真实范围，逐项保留缺项。
3. 由同一精确 owner 将查询、界面和 Git 观察传给 observe-stages.mjs。组件在后票落地并安全排空时写 original-ordered-step4-and-second-writer-custody.json，包含首票实际通过、独立受审的专属集成，首轮 B2 的原生结束及准入释放先于 C 原派发；C 在同一实际集成版本领到当前产物和审核报告，在独立树只写 state.mjs，原生提交父提交为受准集成，AC2 回执绑定当前首末字节。当前 R480 需要 C 同一 worker 的 armed、attached、closed(kind=drained) 及等同根出生身份，之后才可核原准入 released 与 native-terminal-verified。缺事件、错误身份或序位、进程组仅事后消失，均不能当安全释放。
4. 该组件在第 4 步调用可选 onStep4，并保留原观察器对正常后续工作的观测。接线时以同一实际 Work/Run 的 B 或 B2 当前精确审核收据、native Task/Run/turn、冻结成员模型与真 capability run 的 driver，以及该 Profile 当前主进程合同资格调用 verifiedSecondExecutor；不能从角色名字推定执行器。真正第 4 步取证不要求业务最终交付，已经实际派发的后续工作仍需正常收尾，不能自动中断或把进程清理替代业务 release。

本次没有读取凭据，也没有启动 App、模型或 Docker。正式用例新增通过 0。
