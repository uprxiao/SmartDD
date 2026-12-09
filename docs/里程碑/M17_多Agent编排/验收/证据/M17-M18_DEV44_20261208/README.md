# DEV44：单一负责人直办纯文档的真实收口缺陷与修正（2026-12-08）

依据 [DEV42 批量验收策略](../M17-M18_DEV42_20261208/README.md)，优先判断相同前置的一人轻量文档和确认稿修订（M17-A005、M18-B022）。冻结评审需求及验收合同不变。仍只验证既有受限私有文档范围，不引入通用项目工具、代码执行、原生权限或额外业务。

## 独立真实本地缺陷

[独立 A 原分析与真实红](independent-A-red/README.md)，[原实际业务真源摘要](independent-A-red/direct-closure-actual.json)、[原断言报告](independent-A-red/direct-closure-vitest.json)。真实 SQLite/原 Work/计划/成员/原 Task、唯一自己负责的私有文档节点、真实封存文件、自身冻结确定性验证、原 M14 终态与实际入账资源释放；原生供应商/实际进程为明确受控本地夹具。活动原回合内提出交付正确被拒。真实终态、预算结算、原 admission release、attempt 完成及当前质量 PASS/交付 ready 后，宿主未给同一负责人任何后续收口输入。Work 仍 running，0后续、0交付请求，且没有子委派。原断言期望唯一原终态关联后续而得0，真实产品缺口确立。

B022 [独立原证审核](independent-A-red/b022-existing-evidence.json)显示：此前实际稿V1/V2与其它真实 V1 受理不能串作同 Work V2 正向；需同原用例后续真实原历史及准确一次受理/重复保护，没有减少原判据。

## 最小生产修正与约束

独立只读设计复核确定保留 `requestDelivery` 和 `verifyDelivery` 原门。提前接受活动回合的交付意图会改变原证据口径，不采用。仅在真实本次 host 的原 direct completed 事件、同冻结已受理的一人原文档节点、准确 source Task/Run/Turn/原 attempt/角色 binding、原终态及实际 drain、当前唯一必要门 PASS、当前可继续权限均已核时，给同原负责人一条稳定 key 的非真人收口通知。限制在现有 `private-work-documents` 精确 policy、无项目路径/实现候选/集成/额外独审/延期。使用现有 `enqueueHost`，`wake=false`，不解除用户停止，不提供新授权或新角色/工具。原消息已存在（任意状态）不再发。旧宿主重启扫描没有本次 live 信号，不发行新消息。未知、不可证资格、暂停/取消、非本原规则或旧合同不发。仍须负责人经原真实门申请交付并在原通知新回合实际完成和释放后由现有门核证；通知不是交付成功。

[准确差异](exact-delta.patch)为一个生产文件 `work-runtime.ts` 和三测试文件（含 DEV42 的两旧测试前置修复）。没有改动已审需求、原模板/方法、供应商准入或权限配置。

## 实际复验

- 根协调者把独立红改为6个原可观察行为，其中 live 必须有原后续，recovered/paused/missing-qualification/wrong-policy/unknown 必须没有。仍走真实原 M14 终态和 admission；不调用模型/实际项目命令。[原生产复核](direct-red/vitest.json)只有正例红、5绿。修正首次[真实后续入账但夹具红](direct-green/vitest.json)为 accepted→failed；[原诊断](direct-observer-diagnosis/output.txt)是旧受控夹具漏给 DelegationService 接同一 managedWork 边界，正常共享目录门拒绝。按实际生产接线给两服务同一明确拒原生发行的受控边界，未放宽任何生产权限，原期望不变。[同判据6/6](direct-green2/vitest.json)。后续又确认 unknown 不得新增任何状态的 Turn，最终关联回归包含该更严断言。
- [准确现行8文件关联回归](related/vitest.json)：357 个软件断言，355通过、0失败、2原条件跳过。两 TypeScript 配置直接使用已有本地编译器 exit0。独立空 HOME 的 `pnpm` Corepack 执行原前置因未缓存 npm registry DNS 不可用而未开始编译，保留其原错误，不安装依赖；本地编译器直接执行相同两 tsconfig。
- [新冻结源清单](DEV44-source-manifest.json) SHA `83b26978c944ac56b66bb21d1416835bd660b90e93e9b21ccfce26ebb7e3ce04`，343 路径，[可恢复冻结覆盖](DEV44-source-overlay.tar.gz)，[4路径精确变化](exact-delta.json)。[实际 macOS arm64 隔离包构建](build/output.txt) exit0、SQLite/PTY/Voice/FileBroker/Office/FileWatcher六项 native smoke 均通过；[实际包哈希](build/packaged-hashes.json) asar `621007f47a6070fcc6ab67cdbcec95963841dffc297655a8ac4a7822d877d80d`，exe `a80439c229e9e1dbf3e2eb712084b3a3db5c6f5002af08a4fb23f52079c2ffa3`，真实 `out/main/index.js` 新 host `7f587cad68f221d2edbe2fe4d5b8a3e2911f3d0c8117a8153b2d9a7e18b7aa18`，包内确含新通知稳定键且与编译源字节相同；[构建后343源路径核对](build/postbuild-source-check.json)零不符。版本仍0.1.7 trial，不是发版。后续同原已批准隔离 Profile 必须取得新 host 的真实资格，再验一个新合成单人 Work，旧 DEV40b 原资格不挪用。

当前只闭合本地可观察的缺陷回归；A005 需真实一人实际问答/文档业务与 E，B022 需同 Work 真版本及真实接受/重复保护，均不增整例。不会因此自动调用广义工具、复制内部资料、安装日常 App、提交推送或发布。
