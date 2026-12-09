# DEV60：A036 首次明确安全临时失败自动一次、第二原结果归账缺陷及正式复验（2026-12-08）

依据 [A2.0 原 M17-A036](../../测试用例.md) F4 U/I（受控真实终态，不要求实际语言模型/S/E），保留原 R08 一次自动同输入约束。计划/原现行角色、资源/权限/预算准入、未知处理不改。以独立实际 M14、HostTools/SQLite、确定性合成文档及受控载体验证，载体只响应真实原负责人通知里宿主的准确合同，无人工代发第二尝试、无实际外部模型或 OS 原生执行。

## 1. 真缺陷与最小修正

旧 DEV49 独立三例 [原实际结果](initial/vitest-first.json) 2绿1红：权限 REJECTED、预算到限正确不重试，真实首次 B 明确 TIMEOUT 未发行/原回执安全排空后，真实通知触发同子 Task/delegation 唯一同输入第二尝试。第二 B 明确 EXITED 原 M14 终态及真实通知 revision2 已有，负责人第二结果读取却缺 `bot_actual_results` 原项。独立 [原件 authority 只读核](initial/evidence/A036-second-result-readonly-authority.json) 原红闭库 SHA 不变、确切原第二件完整、可核，说明非材料缺失或模型问题。正红清场时受控原第三负责人回合 UNKNOWN 保留；原库禁止重开。另独立新受控 unknown 负不重发，原证与所有四根[物理审计](initial/evidence/A036-first-batch-immutable.json)保留。

根因：M14 `finishChildOwned` 将原 card、`result_revision`、`notified_at` 与真 `turn.accepted` 同外层事务提交；成功子结果后续 `delegation.changed` 也唤醒宿主，已失败的原结果不一定再次产生该事件。旧 `BotHostWorkRuntime` 未消费该已持久原通知事件，第二已知终态扫描早于原保存。没有修改 M14 通知、原 receiver、发出、预算或权限机制。

新增最小 [精确修复与回归差异](exact-delta.patch)：仅对 `turn.accepted` 真实 notification 事件，先核原本地 turn、精确 `result-` 原 M14 attempt、真实持久 `notified_at`/child result、原 delegation 子任务父子归属、真实 child terminal、父子同 Work/WorkRun 的已受理成员绑定与 managed 标识，再调既有原回执 reconcile 的 set 合并唤醒。事件仍只是 wake hint；下游照旧核所有原回执、收尾、当前门。没有 kick、新原生发行、重置 UNKNOWN/授权、改复核或业务策略。原普通/无原件/外归属通知、事务回滚均不得唤醒；相同原本地 accept 重复不新发事件。

针对事件顺序/归属的真实 SQLite/AgentStore 独立 U，私有首轮 fixture 错将函数当 Source（[原红](unit-red/vitest.json)），更正同原实际身份后 [产品真红](unit-product-red/vitest.json) 原期待唯一已提交 Work 唤醒实际0；修复后 [原同判据1/1](unit-green/vitest.json)，其它负项/滚回/重复仍核。冻结 DEV60 源 324+19=343 项（仅 `work-runtime.ts` 与 `plan-service.test.ts` 两文件改变），[可追溯新基线](DEV60-source-manifest.json)、[可恢复覆盖](DEV60-source-overlay.tar.gz)；两套 TypeScript 均0；冻结四关联文件 [229通过、0失败、2条件未执行](frozen-tests/vitest.json)，这些不增加正式用例分母/分子。旧包仍是 DEV49；新真实包构建单独记录，首轮由于 node-gyp 子进程 PATH 未含已固定 Node 而终止，[原失败](build-first-failed/output.txt)，未产包。

## 2. A036 原4步骤独立正式结果

| 原步骤 | DEV60 实际受控业务证据 |
| --- | --- |
| 1. 明确安全临时终态、原操作及实际排空 | 新实际源3/3 [独立复验](DEV60-retest/vitest.json)；[正向精确原事实](DEV60-retest/evidence/A036-automatic-controlled.json)。原 A 真 sealed V1，自查 PASS，必要 B 第一次 exact `262a6c…`（原真实 M14 turn `07ca3f…`，terminal :9）pre-open TIMEOUT，host 已知未发行、原预算取消/not-issued、真实 receipt/无 Run及native、原 admission 安全释放。 |
| 2. 唯一同输入自动重试 | 真实原父通知 `a7086d…` 唯一提供 `safeTransientRetry` 合同，通过真实职责源和现有原准入调用，精确同输入/同合同、同 B Task `1e4ba…`/delegation `64eda…` 唯一 ordinal2 `a5bbd58…`。受控载体自主响应实际通知，而不是人工触发或 Host 假扮角色发行；不冒真实模型推理。 |
| 3. 第二明确失败、原结果和无进一步自动 | B2 原 EXITED turn `e8ea9d…` :21，真实终态、原未发行/安全排空；修复后第二真原通知前原精确 result revision2 `c8c1c412…` 实际进账、consumed（host原终态归账非专业通过，manifest303B）。原两次失败和原通知/两原预算完整，只有一次真实重试动作；第二通知无 descriptor、无第三，受影响节点技术 failed，原 A V1 和必要独审未放行、无交付；专业明确复核 FAIL 计数/receipt/executionFault 均0。不把技术失败冒业务审核或全 Work 自动暂停完成。 |
| 4. 权限、预算、UNKNOWN 不自动 | 新真实独立 [权限REJECTED](DEV60-retest/evidence/A036-rejected-no-action.json) 和 [budget cap](DEV60-retest/evidence/A036-budget-no-action.json) 实际原控制拒、无安全合同、无额外尝试或发出。旧实际 unknown [DEV36/37](../M17-M18_DEV36_20261208/README.md)、[DEV50/52 当前原同键和预算](../M17-M18_DEV52_20261208/README.md) 及原先新独立受控负只核同原 unknown 不重发、不释放未知，没有新的真实外部请求，原持续未知并不计业务FAIL；本轮 DEV60 不制造/重开旧 unknown。 |

三独立 DEV60 业务实例实际 [闭库精确本地核验](DEV60-retest/evidence/A036-DEV60-immutable.json)、[原 worker/句柄释放](DEV60-retest/evidence/A036-DEV60-release.json)：原 worker9868 已无、三根无 holder/WAL/SHM、所有实际请求/在途/凭据等0、原文件和DB摘要始末相符，0新unknown、0真实供应商、0新 App。旧4根原红/未核、受控原清场状态不修改。不以人工直接 settle 掩盖原错误。

**原 A036 F4 U/I 四步骤全部通过。** 与已通过 A032 原未知、A067 父预算及 A068 部分业务保护的原证合并但不重复计数。该条没有真实供应商和 E/S 要求；其它现行新构建验证及 A105 真实物理页面仍按各自原合同。正式计数唯一见[联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账)，[清单](manifest.json)。

## 3. 当前 DEV60 新真实包及构建恢复

首次原构建 node-gyp 找不到 PATH 内的 Node（上文）。补入本机准确 Node v22.23.1 后原重试完成依赖编译/固定 Rust1.92.0、Vite 产物，但 electron-builder 的 pnpm collector 使用到私有 HOME 下找不到 10.27.0 的旧包装器，明确失败；[原第二次输出](build-pnpm-collector-failed/output.txt)保留，原部分包仅为 Electron.app，私有保留，绝不作为可运行 WillYou 结果。
已核 [恢复前全部343源/同次编译主文件](build-resume/resume-preflight.json)，在同一私有 build source 下只用本机已安装锁定 pnpm **10.27.0**（实际私有 env 版本核），从原编译物恢复原 electron-builder 打包步骤与同一 release native smoke，不擅自重复下载或修改源码/锁。实际 builder/smoke exit0，[六项实际 smoke](build-resume/smoke.txt)均 passed，macOS arm64 0.1.7 试验包。
[现行实际包哈希](build-resume/packaged-hashes.json)：asar `d8848117…f813be`、主程序 `3e5bc067…f8479`、真实 host contract `588ef685…58c5f`（**与 DEV49 不同**，原供应商资格只作为旧实际历史，不自动转移当前，当前任何新的真实资格须重新独立核），native 文件与 process identity 二进制源原 SHA 一致。实际归档 main 与原已编译主文件逐字节对应，343 工作树/冻结/包源均一致。[实际后核](build-resume/postbuild-source-check.json)。不安装日常 App、不发布、不改发布版本。
