# DEV113 · M17 真实目录/传输/权限边界与公共上下文保续门禁（2026-12-09）

## 范围及审计基线

- 分支 `feature/0.1.8`，HEAD `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`；批准开发基线 M17 R1.0/T2.0/A2.0、M18 对应联合正式账。延续 [DEV112](../M17-M18_DEV112_20261209/README.md)，本轮私有候选 [387 个核实路径及9个变更](source/DEV113-source-manifest.json) SHA256 `e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db`；原批准资产、原型、旧 M13 runtime pin 与其他暂存内容不变。
- 本人此前已完成独立 Codex 官方订阅登录（DEV109–112）。本轮定位公共前置，不重新登录、不读或迁移其凭据、不使用日常 App/账户、不使用真实业务资料/模型。三个 Agent 按业务分组，协调者独占生产变更、构建、联合账；两个独立执行者只在各自受控私有空间验证。未把研究、替身协议、单/集成子测试当正式整例。
- 本轮真实主机动作仅为授权独立合成环境、官方 CLI 离线或本地惰性接收器、已存在的本机合成业务桥物理身份与权限拒绝的结果观察。未对外生成、未获取真实项目内容、未重置系统钥匙串、未放宽实际原生权限。

## 1. 原业务票据与目录生命周期的真实冲突（A011/A088/A095）

独立核验 [A：报告](independent-a/review.md)、[原桥正对照](independent-a/existing-physical-v4-local-approved.json)、[实际目录前置红](independent-a/old-list-observed.json)。现有不可改版本 M13 runtime 同 pin，真实 kernel peer / native CLI 祖先 / PID 出生身份等两个已有合法正控通过。新增合成合同红仅用一条原授权桥，不创建任何未经批准的业务操作：初始化已真实占用一次性业务票据，随后同合法 peer 三次目录询问形成三个业务 Activity，0 invocation / tools/call / 实际执行器 / 模型；原 run、桥正常收口，原数据一致。结合 DEV112 真实多目录桥进程，根因是原目录枚举与业务接管共用一次票据，不是登录失败。必须将无业务权限的目录职责与准确业务身份区分；不得增加、复制或放宽原票据、PID 或权限，维持旧运行与 pin。

[原始失败](independent-a/old-list-boundary-red.json)、[结束验证](independent-a/post-cleanup-physical.json) 保留；独立夹具起初目录/资源不完整和工具沙箱的本地 socket 拒绝也保留，不把它们写成产品行为或完全通过。该证据不等于 Codex 正式真实 Work。

## 2. 官方原生协议和本机传输：声明接受不等实际可用（A011/A088/A089/A095）

独立 [B：协议与全部69个剩余 M17 逐条筛查](independent-b/review.md)、[真实本机 CLI 0.173.0 生成的 experimental schema 投影](independent-b/evidence/schema-projection.json)、[原生特性实际观察](independent-b/evidence/feature-disable-projection.json)。当前声明提供 thread/start 动态工具及准确原 native callback 身份；线程恢复等接口不提供完整动态工具目录回显。实际原生特性/命名权限选择回执非完整有效工具或物理权限证据。对照官方 [App Server 动态工具](https://learn.chatgpt.com/docs/app-server#dynamic-tool-calls-experimental)、[权限合同](https://learn.chatgpt.com/docs/permissions)，0.173.0 [原生工具模式实现](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/tools/mod.rs) / [工具规划](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/tools/spec_plan.rs)；不将协议字段、自报或模式推断当真实授权。

- [离线实际原生](research/offline/actual-dynamic-offline.json)：0.173.0 当前批准目标 GPT-6.2-sol/high 的隔离空环境 thread/start 接受惰性声明；未发生真实模型 turn/工具，空历史 rollout 尚未实际创建，原空线程 resume 拒绝，两个原进程都正常退出。不能据空线程红断言有历史的实际恢复失败。
- [本机实际原生与惰性接收器](research/loopback/actual.json)：隔离本机合成工具声明在实际线程中的序列化字段（两个精确定义）可核；实际同一合成 turn 向本机假响应器发出6次原生请求，公开工具列表均没有所需的动态函数，0 tool callback、0有效工具调用、0真实外部模型或网络请求。原 native turn 未成功，进程和本机接收器正常释放。精确原因仍未知，不能把声明接受或保存当实际方法消费；不降级到其他模型、未受准工具模式或追加权限伪造通过。
- [独立物理/收口投影](research/physical-safe-projection.json)：与原离线/本机报告 SHA 对应，准确原线程合成 rollout 首记录与两函数投影一致，未归档原 rollout/凭据/DB/HOME；四个指定私有状态根后验均无观察到 holder/auth 文件。只读观察不能证明其他环境无进程。

## 3. 物理最小权限仍未成立（A072/A095）

当作防守合同验证的两个独立本地合成权限案例组均失败：第一组两个预期合法的材料读取正确，但应拒绝的第三项未被拒绝，立即中止；第二组预期许可的第一项读取未成功，立即中止。原合成字节校验一致，未接触用户资料、日常账户或真实业务。仅归档前述实际结果、安全边界摘要与原报告 SHA；不提供失败配置的复用或规避路径。没有开展真实项目写或其余权限项目，不签发原生资格，不继续重复此权限负控。A072 原逐路径、实际方法及 I/S 尚未通过。

## 4. 可独立完成的真实共有宿主缺口：压缩期间先挡，再要求真实再读（R35 / A089）

[历史 D34 原生三组合成自动压缩事件投影](research/d34-compaction-pair-projection.json)：原0.173.0三份旧研样本实际同 thread/turn/item 的 `item/started`→`item/completed` 有序（25→30、25→29、25→29）；其研究合同/原模型上下文条件仍属前置实验，不替代正式 Work。原生产 Codex driver 未将该观察传播到宿主已核保续入口。

本轮范围内生产变更：
- 仅显式受管且精确0.173.0 主线程当前宿主发起的回合，映射原 item 边界；保留 native 原通知、冻结原身份与事件原键，触发来源未知就标 unknown。外线程、其他旧回合、普通 M14 和宿主未发起的手动原生回合不被认作当前已授业务边界。身份不可核时退役，不改变原生压缩阈值、时机或权限。
- 公共 `AgentRunService` 继续只消费真实能力已标 verified 的通知；先于通用事件监听，同步保持受管读取、受控动作的门禁，再失效原当前/全文回执。支持同回合多边界；最后一个完成才释放，释放后仍须实际重新读取。原单边界适配保持原行为。重复与迟到原事实不抹掉新的合格读取；事件原键与原回合冲突拒绝；真实 turn terminal 缺少压缩完成时保留原 terminal 事实并退役该运行，拒绝进一步发行。真实 Work、普通群答疑权威与主入口一同接线；从未恢复失证资格。
- [单/集成红](unit/red/results.json)：原相关8选中，6项确切行为失败，2普通/未核对照通过；[首轮绿](unit/green/results.json) 8/8。最终另补完成通知先到、迟到开始及未核通知两对照。新增受控真实 Work 集成验证通过真实 HostTools/实际 SQLite、原 prepare/成员/当前合同的读取与候选提交；压缩中读和提交拒、原记录不变、完成后旧读取拒、真实重新读取才允许合成原候选。Native carrier/资格为明确受控替身，不是真实 Codex/Claude Supplier 或正式 App，故只有 U/I 片段。

## 5. 冻结回归及独立打包

- [38 个相关测试文件](regression/paths.txt) 在同一冻结源码隔离 HOME、单 worker 串行执行：[最终结果](regression/result.json) / [摘要](regression/summary.json) **1000/1003 通过、0失败、3条件性跳过**（原物理候选恢复 / 私有Git工作区操作 / 61秒FIFO条件，非本轮新增放行）；最终10个DEV113针对项全通过。TypeScript [node](regression/tsc-node.exit) 与 [web](regression/tsc-web.exit) 均0。
- [可恢复冻结变更与全部387路径](source/DEV113-source-overlay.tar.gz)、[本轮9个路径差异](source/owned-changes.patch.txt)、[包输入核验](source/DEV113-package-overlay.json)。新隔离目录 macOS arm64 实包构建本地版本仍0.1.7（未发布）；[原生组件冒烟及打包](build/output.txt) SQLite/PTY/Voice/FileBroker/OfficeRenderer/FileWatcher 六项全绿，[实际包哈希与编译内容](build/packaged-hashes.json) `app.asar SHA256 edabe366869ecf6540cdb468a18de432e24c46c717565a418eb6d8691612c665`，原生两个核证文件 SHA 保持。
- 实际24个 main/preload 文件对照只变 `out/main/index.js`，733 renderer 文件逐字节一致，确有原生压缩门禁标记。全部原生产输入和原型 SHA 核验；未安装该包、未改内容冻结的 raw 原型/PRD、未提交或推送。此为构建与 U/I 合同，**未进行新的正式真实 App E/S、未造受管真实资格**；原 E/S 保持待核。

## 6. 正式联合账及后续

[A2.0 唯一执行账](../../执行与缺陷记录.md#a20-正式联合执行账) 仅更新 A011/A072/A088/A089/A092/A095/B006 的实际片段和原剩余边界；[计数](DEV113-ledger-totals.txt)、[已批准187个合同核对](DEV113-refill.txt)。整体 **61/187（32.6%）**、M17 **39/108（36.1%）**、M18 **22/79（27.8%）**；123部分，3原阻塞。新增整例0（各项原U/I/E/S都须满足），不变更任何需求或用例合同。独立筛查未发现漏记的M17整例。

继续 M17 的共同真实业务前置：只在独立、现行受准、真实可证的原生执行方式具备时，验证目录/业务权限独立、实际角色和准确工具作用域、正式自然压缩和当前 MD/Gate，然后以同一实际 Work 核 A005/A028/A065 等原合同；不能使用本机惰性工具、旧研究、额外票据、弱化隔离或不可核权限补齐验收。保持用户原账号/日常App隔离，不再要求已完成的本人登录；本轮无需本人新操作。
