# M17-A017 原 I/E/S 判定和安全系统层差额（DEV72）

依据 A2.0 原 A017 四步骤，不新增真实模型或通用 ACL 要求：

| 原步骤 | 现有或新增实际结果 | 差额 |
|---|---|---|
| 1 prepared/rejected/accepted 三种历史 | DEV07 g2-a017 真I；DEV23真App原A/B/C/D且原B唯一accepted WorkRun；本轮新私有真实SQLite A/C原accepted、B旧撤回、D独立旧prepared | 历史不是重新执行资格 |
| 2 正常重开，无前端requestId | DEV23实际同物理DB重开、实际8次原生历史选择；新I实际关/重开同SQLite，通过原scope列表找历史 | 不需重新同一App实测三历史 |
| 3 原来源列表/详情并试有权继续 | DEV23真E读原记录；DEV53/A008原prepared真UI点击确认，同原key按现况安全拒（无当前实际Profile）；新I从同原scope重开历史取同原key，真实Host controlled预检资格下同原A唯一受理、重复原receipt，无新增运行发行 | 不冒真实供应商正向；原合同是“试有权继续” |
| 4 撤权后旧凭据访问/接受 | 新私有生产完整WorkController+isMainRenderer在既有仓库 Electron 生命周期替身中，原合法旧壳随正常销毁/替换失权，实际五方法防御拒，全实际域行及clock不动；新当前壳有权归档独立Team，使原D prepared同原key正式team-archived拒绝、0Run，旧候选和其他历史保留；当前有权用户仍可查原拒及重复accept只回原拒。 | 原真正Electron/OS trusted sender 撤权的同原实际系统层仍缺。正常归档仅是执行范围撤回，不是撤销用户读取历史身份；跨项目不替代实时撤权。 |

当前源码：work-controller.ts 每次操作都调用生产 app/window.ts:isMainRenderer（当前唯一 WebContents、mainFrame、原文档 URL），work-service.ts 的 Team/Project/Task archive 是写限制；同一合法用户历史只读仍是 R10 正常产品行为。TeamService.setTeamArchived 主动以原 receipt 终结该 Team 的 pending prepared，且拒归档未安全排空已受理工作。未发现正常产品的把已有普通 Task 移到不同项目并撤回原读授权的入口；不删除项目/任务或改数据库身份来制造失权。

## 唯一安全候选 S（只设计，不运行、不做攻击复现）

现有 M16 B10/C06/C09/C10 系统证有真实壳丢失/重建及旧代际事实；不能直接替代 A017 同原 Work 授权/回执。当前包正常用户关闭主窗是隐藏，并非必然销毁受信 sender；同文档正常重开仍有权，因此不能将普通导航视作撤权。

如果之后明确授权真实 Electron 原生生命周期测试，隔离建**独立、确切自有**测试实体；不打开任何旧 Work/未知库、不接供应商/项目操作。可使用真实 Electron 运行时的最小防御集成夹具，编译/绑定当前正式生产 window.ts、window-host.ts、WorkController、IPC注册与SQLite服务（冻结源校验），普通原主壳只显示合成无害文本和原准备。真实、当时有权的原用户请求由可信主进程测试观察器记录原实际 IPC sender/frame；仅保留**已经合法发起的同一 pending 请求**的原观察。在独立真实原壳生命周期结束并由正常生命周期建立新主壳时，实际原 WebContents/frame 失效、原接收方退权，由可信测试观察器重新核验**原事件**的当前 isMainRenderer/生产 controller 结果；不能从失权页面主动新发请求、伪造事件/对象、跨应用读取、改生产守卫或启用调试绕过。若原事件对象已被生命周期销毁，保存真实销毁/拒绝回执，不生成替身冒原系统证。

断言：建立原有权事实和真实旧事件身份；真实系统生命周期撤权后，原已合法发起信号不能进入 Work effect，原独立 prepared未被接受、无新键/Run/Task/queue/供应商；新当前合法主壳仍有权查原历史，旧拒绝历史不删。实际 system identity 和事件证必须是同一原请求、同一正式守卫，非期望值或合成 native fixture。普通 E 已覆盖正常产品历史与按钮；上述仅可评估原 S 真源权限撤回，并记录测试隔离和受控持有边界。

若无法在批准的真实系统生命周期与正常公开路径取得该原事件/拒绝事实，则不人为制作不可信 IPC 源。A017 留精确 S 缺项；不得因 M16 旧壳证、当前真实 I guard 或归档合法写撤回而提前整例通过。与 A011/A025 的真实原生项目 ACL 资格分别验收，不能被这里的历史来源撤回代替。
