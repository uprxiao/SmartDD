# DEV32a：实际接管 owner 修复、真实群答疑与原 native 会话跨重启

2026-12-08，feature/0.1.8，原 HEAD e62c1a7f1。原 R1.0/T2.0/B0.12/A2.0 和 187 条合同不变。

## 根因与修复

DEV32 实际群回合未发行：[原 owner 冲突](DEV32-group-ownership-diagnosis.json)。M13 对同一宿主的能力运行接管使用了另一世代 ID；真实 M14 成员发行门正确拒绝。DEV32a 统一两个服务于原真实主进程身份，校验原 owner ID/PID/进程出生时间而非放松门禁。原已失败、未发行且排空的回合按原 receipt 安全释放成员槽，不重发、不换旧请求键。

原 2 次定向超时及精确复验均留存：[原 owner 红证](DEV32a-owner-targeted/host.txt)、[原群红证](DEV32a-owner-targeted/group.txt)、[2/2 定向复验，153 deliberately skipped](DEV32a-owner-retest/vitest.json)，[Node/Web types](DEV32a-types.txt)。这不是全量软件回归。实际构建退出 0，[包原哈希](packaged-binaries-sha256.json)，asar c512849d493b8b9fd390b9b40a4faa15152459dbab08070941c224a529ec1889，6 native smoke。冻结覆盖 334 个源码/批准输入（333 前版，8 处此次实际代码差异；原 scope 其他 index 不变），[源码清单](DEV32a-source-manifest.json) SHA 9b29bad16f66b496c6e48b6a9420fc25ed995a1b433e40ba8ae829a099cee290、[覆盖归档](DEV32a-source-overlay.tar.gz)、[准确暂存](DEV32a-source-staging.json)。

## 实际 App、实际供应商、系统夹具界限

同一原隔离根继续。真实 App UI 显式启动新**构建**的实际资格核对：4普通合成库存页、7轮、实际原生自然自动 403457→57000、手动 122421→1995、同原 session 恢复、4 合成结构提交/12原实际宿主读取收据、两原进程正常结束。原自动事件前无既有读取被实际作废（invalidatedPriorRead=false）；不把它写成原生旧读取失效正向。20 HTTP200、6 HTTP400 保留（仅原生内核自行请求、代理无重试，无 Guard 拒绝）。

随后实际 CDP 群发送 **三个不同合成问题**，真实 Opus 5.5/high 回复 −3、2、9，逐条同时核本地原 Task/turn、实际 MCP current/full-input 收据、各原终态与 release。第一、二条同一次 native 会话；App 正常退出、重开后第三条仍同原生 session（代次 2→3），没有另造会话、没有正式 Work/WorkRun/attempt/delegation。旧被拒问题及原未发行失败记录保留，四原 admission 均安全 released。两次实际 App PID 正常退出 0；11 个已记录的 App/CLI/bridge PID 和原 loopback 端口清场。

[完整实际业务记录](DEV32a-real-group/result.json) · [独立逐事实重算](independent-review/audit.json) · [独立审计和逐原用例覆盖](independent-review/README.md)。本次与独立复核均未访问日常 App；不使用真实业务资料。实际 OS safeStorage 仍不可用，实际业务通过严格公开合成测试存储前置＋独立实际批准 Model Hub 上游桥，实际密钥仅由外部测试进程持有。不能当成真实 OS 凭据层通过。

**真实 UI 缺陷：** 三次截图保留但字节相同（旧滚动位置），不能算三个独立视觉状态；已完成/失败的卡片仍错误呈现“等待资源”徽标。实际业务/CDP/SQLite 与独立重算正向不掩盖此呈现错误。DEV33 后续修复投影（原消息受理收据不改变，实际当前回合状态独立显示），需实际实包复验。

## 交付与未完成

本轮只解决原群接管业务与恢复；正式 Work 权限/真实成员专业互协、完整项目 ACL、其他实际驱动、日常配置实际安全存储、三条视觉及相关原合同各层仍缺。原 187 正式账新增整例通过 0；当前结果逐条以唯一联合账为准。独立只读审核实际源码、运行和回执哈希及原错误，白名单不含原 DB、真实凭据、实际私有 HOME、原 native 原始日志或完整含环境的运行驱动。

[证据清单](manifest.json) SHA 1ab74cabae73810ac3fbb501e14e01d25d42ca3250abe19fc36059e76b334f5f。未提交、未推送、未合并、未安装日常 App、未发布。
