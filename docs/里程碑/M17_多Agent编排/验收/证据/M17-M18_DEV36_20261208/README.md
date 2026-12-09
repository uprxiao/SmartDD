# DEV36 / DEV36a：原 UNKNOWN 只读回执、实际物理单槽排空与真实 App 自主局部验收

## 冻结基线

- 2026-12-08，feature/0.1.8 / e62c1a7f1a3d3fcc32801f173ac6860bd860e055。[DEV36 源](DEV36-source-manifest.json) SHA256 `3c6cbe2efd0b76de56dcd59e4bdb4d23f6869cc8cf12451088b05af413ba4f98`，[DEV36a 源](DEV36a-source-manifest.json) SHA256 `4cb4c96e88744d5d0dcac1bd1d93a49449721832868df9a30a3904f760b5648c`，各 339 项，两个 [DEV36](DEV36-source-overlay.tar.gz) / [DEV36a](DEV36a-source-overlay.tar.gz) 可恢复 overlay。[10 个本轮源码最终暂存路径／全339项索引核对](DEV36a-source-index-check.json)，其他已有暂存未变。未 commit/push/install/release。
- macOS arm64 实际 DEV36a 包 `0cb3609764a29a503f01cd12f397b3292e149c39d42af835fdc850309011d3c8`（[asar/原生 hash](packaged-binaries-sha256.json)，[构建输出](DEV36a-build/output.txt)，exit0 六项 smoke）。[归档清单](manifest.json) 201 文件 SHA256 `df99174ee550c2c84c306708037180da094be549bca5665e7fd81a450e334394`。两次实际复验沿用同一包，不混同软件层。

## 1. 原业务未知查询的真实软件红和修复

独立 B 在使用真实宿主服务、实际 SQLite 原 M14 行和受控原生事件的 A032 验收中发现：已关联同一原 M14 子任务、delegation、attempt、run/turn 的原未知回合，调用原派发回执查询会被错误写回 dispatched，原节点 unknown→in-flight，重复增加受理事件，原门由 BLOCKED 变 WAITING。原 M14/预算仍未知，未新增真实模型发行，但属于真正产品状态漂移。不能因已发现原受理回执而重置**已关联尝试**的原业务结果。修复前后原判据、精确结果与原闭库 immutable 审计均保留，未覆盖私有原DB。

- 协调者原 [真红](DEV36-unknown-red/vitest.json) → [两项绿](DEV36-unknown-green/vitest.json)：已关联 UNKNOWN 的多次查询/不再发行/原门与原回执计数；另未关联原派发的迟到真实受理仍可同键一次关联，不创建替身。
- 独立 B [判据报告](independent-B-unknown-original/DEV36/evidence/report-dev35-dev36-recovery-b.md)、[机读](independent-B-unknown-original/DEV36/evidence/coverage-dev35-dev36-recovery-b.json)，原 DEV35 两次同物理只读复核保留；DEV36 重验 8 项独立软件判据通过（不同测试数据/工作身份，不代实际供应商）。A032、A036、A067、A105、A106 新增 U/I；包括实际父预算唯一原子预留、同 M14 子任务的两个原 resultRevision、约 1.6MB 两份原件逐页真实完整重组、乱序机械消费、不新增唤醒、闭库新 worker 原件回查，以及独立获准 Work 的实际宿主文档交付。仍按原合同缺真实模型/专业执行/E/S 等，不新增整例数。

## 2. R33 物理资源释放与业务/预算未知分离

原真实 DEV33a reviewer 在实际中断后，有确证的原 CLI/bridge 已物理停止，但初次 DEV35 仅保留 UNKNOWN。现严格在以下原事实全核后，只释放私有已发独立委派的**实体成员槽**：原确切 M14 子任务/尝试/运行/回合与原已发行 UNKNOWN budget 收据；以前宿主原 owner 和已恢复 stopped/HOST_INTERRUPTED 的真实 launch；原实际 launch group fresh stopped 且为空；全部登记 CLI/bridge 的原 PID/birth、已终结状态、fresh process stopped；无原业务/原生后代或待处理资源。只针对私有隔离政策的已关联子任务，不替未关联派发或共享写入释放。原业务、证据、预算、质量 Gate、UNKNOWN 和 Work 继续门均不清洗，不能借此重新发行；确实独立 Work 才能另领槽。

- [协调者全回归](DEV36a-regression/vitest.json)：191/191，Node/Web [冻结类型检查](DEV36a-frozen-types) exit0。实际本地受控进程观察、原真实服务合同、前端分清资源已排空和未知原结果。
- 独立 B [R33 报告](independent-B-physical-admission/corrected-retest/evidence/report-dev36a-r33-b.md)（[白名单/实际路径](independent-B-physical-admission/archived-original-paths.json)），初次私有 DTO 断言红保留；终版 2/2：两个独立 worker 真实原物理库上的旧宿主/Run 恢复；15 项直接负向，另错 owner/Task、无实际委派、原继续拒绝，严格不释放。积极结果真实独立同成员 Work 从原队列领取、验证文档并交付；原已发行次数 3→3，原任务/回合/Attempt/预算全 unknown、Work awaiting-continue/Gate BLOCKED 不变。受控过程不是实际 OS Native；原私有 DB 仅保留原索引不入公共证据。

## 3. 真实原 Work 两次重开（无模型调用）

[原实际物理验证评估](DEV36a-recovery-preflight/actual-physical-recovery-assessment.json)、[首轮原实包 result](DEV36a-original-physical-recovery/result.json)、[后继真实重开](DEV36a-original-physical-recovery-ui-retest/result.json)；沿用 DEV33a 同一确认 Work、实际三 actor、作者与 reviewer 的原 V1，不启动替身。供应商地址只由独立本地拒绝服务接收，本两次请求数均 **0**，没有提供任何真实凭据。

- 新实际包在原真实 M14 reviewer 已恢复 stopped 的原状态下取得 fresh exact kernel group 及 CLI61368/bridge61379 原出生身份的物理停止事实，保存原 admission 同 ID 的 `unknownPrivateDrain` 证明，状态 unknown→released；仍是原 reviewer turn/attempt 与原预算 UNKNOWN，原 Work `awaiting-continue`、原文档字节/原 Plan、原独立 review receipt 0、delivery 0，无新实际任务/Run/预算发行/Work 处置。与独立软件正负向分别取证。
- 首轮群详情菜单控件 opacity 的导航驱动红保留；重新起同包、同原物理数据，直接使用页面现有长期群入口，实际 [原 Work 页面](DEV36a-original-physical-recovery-ui-retest/actual-recovery-failure.png) 显示同原团队、标题、原确认版本和“等待继续”。试操作成员/继续时出现 CDP mouse event timeout，不能宣称按钮/成员完整 E 或系统层已通过；没有发送或改变原业务。
- 两个精确隔离 App PID 59369、60595 均真实 **正常退出 code 0, signal null**，原数据、物理证明、原未知及预算第二次重开和退出后完全一致；监听关闭，两 PID 不存在，日常 App 未涉及。

## 4. DEV35 独立真实页面补验 A（同上班包，不冒充 DEV36a E）

[独立报告](independent-A-DEV35-UI/formal-dev35-cdp-local-report.json)、[原证据和驱动红](independent-A-DEV35-UI/README.md)，66 个安全白名单文件，不含真实 key 或完整 DB。本组 0 供应商请求／0 Native probe；独立历史真实 Profile 原连接证据继续适用但不新增付费。

- B006 实际原 Profile、Opus5.5/high，未核 Native 状态；实际未登记 model/未核 effort 各自明确不回退／不保存。重复方法滚动输入超时，沿原 DEV17 已得局部方法证据，完整真实资格和所有方法 E 未核。
- B016 实际停用 A 默认、不暗替 A2、历史准确冻结；原 default A 预检真实 rejected，0 新 Run，旧 snapshot 原件不变。
- B039 控制前置的四个实际持久明确 FAIL、当前 V4 / 旧四版本与收据、故障显示、普通继续 disabled，有界授权表单精确文字及启用；未提交有界授权、无真实新原生返工复审。
- B040 控制前置的原 BLOCKED/unknown 在实包不具真实原生/安全收尾权威时显示等待及不得交付，未出现预期未知实际结果视图；不伪造通过，不把驱动/前置缺项冒充实际产品缺陷。
- B050 两独立原私有建议实际明确拒绝、重要 policy 用户实际批准；B051 实际批准 V1→V2 文字修订、真实历史精确 ID、停止使用并重开原库，原历史及当前 V2 保留。0 Task/Run/Native；真实模型读取与撤权仍缺。
- 八次正常退出，另两控制质量 App 原正常退出超时，仅原测试句柄 fallback 清理，精确 PID 和监听已不存在，不作正常退出通过。所有原红、复验与真实观察按层区分。

正式结论及剩余以[唯一 A2.0 联合账](../../执行与缺陷记录.md#a20-正式联合执行账)为准，仍无新增整条例通过。真正四岗、官方六岗软件闭环、实际项目写入/实际测试、本人原生登录/系统等余项继续。
