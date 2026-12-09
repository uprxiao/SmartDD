# DEV41a：同一真实已交付 Work 的离线历史页面补验（2026-12-08）

本批复用原[DEV41 真实返工 Work](../M17-M18_DEV41_20261208/README.md)、同物理隔离数据及准确 [DEV40b 包](../M17-M18_DEV40_20261208/README.md)。源 manifest `55a4311f351d73d775e3d05852a847c2c0083db6f4e2950f27ebc7a391a42d6d`，asar `08729a3b0d56591aa97b6e180ddbe61ca8e39926ec728d7002d7e4595ddd6134`。未修改生产源码和既定验收合同。

## 实际结果与边界

- [独立原完整报告](independent-A-offline/offline-history-README.md) 和[复验原结果](independent-A-offline/offline-history-actual-v2/result.json)保留。原离线首轮在 UI 输入之前因检查器 label 含空格被公共护栏拒，原退出 fallback 仍红；只修私有检查器标签、完整正负检查及实际 CDP 预检，新增 1 次独立同原业务复验。没有模型、正式派发、接口写入或历史重发。原驱动 exit1 不改。
- 真实只读生产 API 确认同原两个文档版本：V1 STALE、历史独审原 FAIL `17afa27f-1ca3-40f8-b388-a0c6d512e58a`，无当前 validation/gates；V2 当前独审 PASS `88df475b-5d7c-48ca-8091-af5b7eb4bee1`；两真实 reviewer 历史、当前唯一允许交付和真实旧下游事件保留。同一事实的 API 不代替页面动作。
- 当前真实页面四个局部判据通过。成果/成员四个实际成员无占用，实际已交付页面；作者及独立审查员当前第2/共2，材料员1/1且无历史选择，真实当前V2内联正文7与精确PASS，真实点击只读原件入口（加载未结束，**不计完整文件浏览**）。当前原Task、真实Turn及冻结版本差局部图保存。
- 5个原实际页面驱动在长内容滚动定位未能稳定可点击，原断言红保留，非业务模型失败。真实原生历史选择没有可靠前台前置，未操作；旧V1/FAIL、下游的历史页面、旧尝试实际切换/搜索、真实长旧回合分页、切回当前及原M14历史入口仍缺，实际原每次时间线 24–57 项，小于 100/page。B029/B038 不增整例通过。真实文档返工闭环不替代 A031 的原F1/F2软件工作树合同。
- 实际复验 App PID75265 正常退出0，driver因缺项exit1；首轮和复验所有准确 PID/监听均已释放。17组本次原业务及原11组旧业务、5件原artifact和真实workspace前后保护摘要 `a92f08360e5f11fde415ed413807eb5c007f0016e88f140cdb91bb530ff325e0` 精确一致。0外发、0新业务、0本地deny请求。详[资源回执](independent-A-offline/offline-history-v2-release.txt)。

下一批按原联合执行账以业务场景分组，原生选择及真实长会话等确缺前置集中处理；不反复启动原已交付业务或重发模型用于补页面。唯一[正式执行账](../../执行与缺陷记录.md#a20-正式联合执行账)不因局部子判据提升整例数。

[原独立白名单](independent-A-offline/offline-history-evidence-whitelist.json) 31件，SHA `3abf9dbe88207176a29211fe5bd0ca62b482f0eb8a39527c477dbb5bb063a629`，原报告及证据逐文件核验。三个已脱敏原 `.log` 按仓库约定以 `.log.txt` 归档，原字节不变，见[原件路径映射](independent-A-offline/archive-path-map.json)。没有私有数据库、认证材料或未获准原始模型正文。
