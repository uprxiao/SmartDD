# DEV35：实际冻结项目源码只读、原生读取周期及原 Work 重启

## 基线与边界

- 2026-12-08，`feature/0.1.8` / `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`；[339 项冻结输入](DEV35-source-manifest.json)（320 overlay + 19 approved assets，SHA256 `dfa0cf923c74625535b3c07d15d7293d1c252554fa1e0b1f8729a9ef997aeb1c`），[可恢复 overlay](DEV35-source-overlay.tar.gz)；核验本轮 13 个 DEV34–35 源码路径暂存及其他暂存条目不变：[源码核对](DEV35-source-index-check.json)。[实际包/原生哈希](packaged-binaries-sha256.json)，macOS arm64 DEV35 asar `ffcdfe2b9306bb775372fd55c3970693901dabbd8a01d00826dbfad15d7ac176`，[构建输入](DEV35-package-overlay.json)、[构建日志及六项资源 smoke](DEV35-build/output.txt)，exit 0；不安装、不发布。归档 [SHA 清单](manifest.json) 106 文件，SHA256 `6e1091d69fd77e012f09f554656888a665b9a226c538bf367790486c5958b30a`。
- DEV33a 真实 reviewer 已读取原件、提交独立报告并执行确定性文本核对，却在部分当前材料重读循环中尚未提交完整独立判决。本轮不改变全文动作门，不放宽身份/授权/已读复用；在原生公共契约当前入口及失败回执明确每次 current 建立新周期，完整读取当前全部 required（或经宿主明确可核复用）后直接执行**同一周期的一个**效果。明确所缺 ref 及周期；不重新发行未知效果。
- 正式项目源码的最小安全支持：计划明确 `shared-directory` / `enforced-read-only` / `willyou-host-project-snapshot-read-v1` / 精确 read 路径时，真实本地 Git 对象按项目物理入册根、HEAD commit、各节点路径/blob/UTF8 正文摘要冻结；预检及正式受理重新核原授权，合同禁止动态扩权；实际原生 cwd 仍为独立物理 0700 carrier，原生文件/命令工具并未开放。原节点仅能经宿主当前材料读取**其**获准源码的冻结提交；不读 dirty working tree、其他节点/项目、目录、符号链接、敏感或超限路径。不支持实际代码写、项目级任意命令、真实软件专业测试、一般 ACL 或任意非官方方法工具，不可据此宣称这些能力已接通。候选页面显示精确路径及仅原提交只读提示。

## 软件层实际结果

| 批次 | 结果 |
| --- | --- |
| root | [独立真实 Git 专项](DEV35-project-snapshot-initial/vitest.json) 2/2；[Git 与 UI 明示专项](DEV35-project-targeted/vitest.json) 3/3。Node/Web 类型检查 exit 0。初次[相应回归](DEV35-local-regression/vitest.json) 109/112（原 3 条是并行测试/构建期间框架超时，保留红）；[冻结源原三条定向复跑](DEV35-frozen-retest/vitest.json) 3/3，没有修改判据或加大测试超时。 |
| B 独立 | [22/22 unique U/I 和原红](independent-B-project-snapshot/evidence/report-dev35-b.md)，[逐判据机读证据](independent-B-project-snapshot/evidence/coverage-dev35-b.json)。真实本地 Git 读取、两个实际根/不同节点、原冻结路径/提交、同范围修订与动态扩权、现况漂移及 accept 原子回滚、真实完整材料和动作门；16 项拒绝。原 DEV34 6 项功能真红、本轮 4 项私有夹具接线红与同判据绿保留。无供应商、原生 Agent 或实际 App。 |

## 实际旧 Work 重开（不是原任务替身）

[原启动前实库摘录](DEV35-recovery-preflight/original-before.json)、[原实包 PID/失败及实际回环拒绝](DEV35-original-recovery/result.json)、[实际读证独立复核](DEV35-recovery-preflight/read-only-recovery-assessment.json)。沿用 DEV33a 同一已授权隔离 Home / userData，不使用日常 App 或任何真实凭据、本次无 safeStorage 替身。原模型地址仅本地拒绝回环，不发真实供应商；收到请求 **0**。

- 原 Work、Run、封存计划、原三 actor、原 2 个 M14 执行尝试与原作者 V1 / reviewer 报告全字节保留；Run `running → awaiting-continue`；原 reviewer 回合、Attempt、成员占用、预算分别 UNKNOWN，原 native.Run 经真实物理旧 owner 清收更新 stopped / HOST_INTERRUPTED。原独立判决仍 0，交付 0，不重发或记为 PASS。
- 原驱动过严地要求原 turn/admissions 数连内部原结果通知都不能增加，[保留实际红](DEV35-original-recovery/result.json)。只读定位增加的唯一 turn / admission 是原 M14 reviewer `result-<原attemptId>` 通知，[精确来源证明](DEV35-recovery-preflight/actual-new-notification-identity.json)：仍 accepted/queued、理由 work-paused-or-terminal，原 Task、无 Run/nativeTurn/budget operation，不新增发行。原运行/任务/尝试/预算操作数量不变，原收据及原文件完整；[fallback 清理后](DEV35-recovery-preflight/original-after-cleanup.json) 与[重启实库](DEV35-recovery-preflight/reopened-after-count-red.json)同值。
- 原 driver 的页面导航因过严断言未执行，不计 E 页面通过。其正常退出请求未得到确证；精确 DEV35 .app 的原生工具返回 cgWindowNotFound (-10005)，没有发系统输入或代按退出。隔离 PID 78510 已不存在、拒绝监听 55440 已释放；仅测试清理 fallback，不冒充正常退出或用户操作。上次原 UNKNOWN 保留真实证据，后续继续复验，不复制原任务或伪造终态。

## 独立 A：DEV34 实包 B003/B010（独立配置，和本轮原 Work 不同）

[A 安全报告](independent-A-DEV34-B003B010/formal-B003-B010-DEV34-report.json)、[报告及原失败证据](independent-A-DEV34-B003B010/README.md)。生产实际服务前置，独立真实 Opus 一次 connectivity 完整 SSE / available（真实凭据仅测试外部 relay，App 仅公开测试标记）；同物理 Profile 闭库 observer 14 错误保留并以实际同库读取验证修正。打开官方副本页面，经真实 UI 填名称/SOP、实际模型选择进入但后台下拉未提交；精确原生 App 工具 cgWindowNotFound，未输入系统键、未创建副本或发草稿请求，B003/B010 仍部分。0 新 draft provider 请求、0 Task/Agent 执行；两个隔离 App 正常退出 0、独立 relay 关闭，先前 DEV25 原真实 copy 证据未抹。本轮没有系统级凭据/原生权限正向结论。

正式原用例状态只在[唯一联合账](../../执行与缺陷记录.md#a20-正式联合执行账)维护，以上不是新增整条通过。
