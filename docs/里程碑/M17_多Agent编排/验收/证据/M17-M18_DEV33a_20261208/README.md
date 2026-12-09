# DEV33a — 原读资料准确文本、原失败反馈及正式文档宿主门补齐

2026-12-08，feature/0.1.8，原 HEAD `e62c1a7f1a3d3fcc32801f173ac6860bd860e055`。前一班 [DEV33](../M17-M18_DEV33_20261208/README.md) 保留了原真实失败、HTTP 与实际原生结果、四完整原输入与中文误述。基于实际缺陷修复，并保留原确认需求及六岗、共享原型 B0.12、所有 A2.0 合同。

[冻结源](DEV33a-source-manifest.json) SHA-256 `c57c7b4b6d34ab71df7793f9115a84ad311a6b1099681a366232ddcd64fcc97d`，337 输入、15 精确增量，[可恢复 overlay](DEV33a-source-overlay.tar.gz)、[包哈希](packaged-binaries-sha256.json)。实际候选 app.asar `3f938f6c3b1aa6de34a1e74ad445d833a6b7a528deb38fc5ed30f88906452ada`，打包及六个 native smoke 全绿，不安装日常 App，不提交、发布。

## 软件层复验
- 原 `readInput` 无损 base64 与原 SHA/byte offset/完整读取/同绑定复用门不改。给实际模型增加同页准确 UTF-8 `text`：普通分页不拆 UTF8 标量，字节 round-trip 相等才返回；无效UTF8/二进制保留原 base64，不猜测。原需求中“库存差额：-3 件”与跨页中英/Emoji/CRLF 的完整原字节、部分读不得发行、当前读取回执都实际复验。
- 原准备 UI 读取真实当前原回合；失败展示安全分类不暴露供应商原错误（M14 原件保留），未知不建议重发或释放占用。明确新群补充使用原 Work/Task/成员实际接收，但生成不同真实用户输入键，不复活原失败请求。纯展示名称变更不换原冻结执行者；执行内容变化仍硬阻。
- 软件层新增/修正：lead 的安全有界返工工具实际授权；同已发行 native turn 的 direct 逻辑节点到宿主预算限不重复预留，独立新成员仍受限；未选用可选方法缺失不阻无关工作/不换冻结版本，必选精确包仍不可绕过；准确 equals 不 trim 原文空格/额外换行；宿主可依原键只读查询保留的真实文档核对 receipt，无新动作；原 B027 旧渲染夹具兼容。
- [独立 B 组](DEV33a-B/evidence/report-dev33a-b.md)：同一实际夹具，前一版 1绿/8红（原件在此）→捕获的 15 路径增量 9/9；此后 coordinator 仅修改原状态安全分类/UI/相关测试四路径，B 组不虚认后续源码已测。该独立组实际 SQLite、M14 受控载体/权限和完整字节证据，不是实际 provider/ACL/E/S。
- 最终冻结相关 7 文件 [162/162](DEV33a-frozen-regression/vitest.json) 全绿。较早 6 文件 147/148 旧 mock 红、旧 typecheck Buffer 泛型红、在源编辑过程中误扩大过滤的 pre 395/396 原唯一红（前后夹具/服务不同 errorCode 口径）及早期 73/73 回归均保留。最终冻结复验含原失败、unknown UI、UTF8 文本和旧 B027。原证据不改结论；正式用例仍逐层判断。

## 真实 App 复验（独立实际 Work 至原作者完成、复核在途，未交付）

[实际执行原件](DEV33a-real-document-continue/result.json)，[原 Task、候选、受理、真实阅读、成果字节和工具回执逐项只读核验](DEV33a-real-app-continue-run/actual-work-audit.json) SHA-256 38b8cb454c814cdd338a4a65dd7609ee7bcd9aa965db56ce478faaffb6da8bfd。

1. 新实际包同原独立测试数据、Profile、三自定义角色与原已确认 Work；实际新构建资格正向（原 native 自然/手动压缩和恢复，25次 HTTP：20×200、5×400）。仍仅公开合成 token/safeStorage 测试夹具，真实授权 Model Hub key 仅外部窄代理。原失败准备回合真实终态/释放保留，[失败反馈](DEV33a-real-document-continue/actual-original-preparation-failure.png) 和 [实际明确新补充](DEV33a-real-document-continue/actual-new-same-work-reply.png)。同 Work/确认/原 Task/actor，没有另建负责人；本构建静态宿主指令变化，旧失败 native ID 87df5f16… 与新一轮 70672279… 不同，**此处不算跨构建恢复原 native ID**。新一轮原绑定贯穿准备、正式首轮和同绑定 generation2 结果通知。
2. 真实负责人读准确 UTF8 原文，自然生成三份候选。第一根 schema 多 integration 拒；第二缺 base/reason/显式候选四项拒；第三按原诊断自修合法，两旧原件保留。实际候选作者/独审判据精确“库存差额：-3 件”“合成库存核对卡原版本”；[计划与预检](DEV33a-real-document-continue/candidate-real-plan.png)，实际十项均 verified，[实际预检](DEV33a-real-document-continue/actual-preflight-verified.png)。原用户确认后唯一正式 Run 52cc3e3a-0c52-4456-b0a5-43d2b2bff15f，同原负责人/actor正式转接。
3. 真实负责人误传计划/材料摘要等多次被正确拒绝、原动作 not-started、无假尝试；随后实际取正确节点摘要，唯一派发作者。实际作者 Task fdd0a89e…，自己的真实 M14/native 绑定、私有 0700 物理 cwd，真实读本次官方 SKILL.md、CHECKS.md 完整原字节，实际提交原卡 V1 a721c676…，宿主真实 literal 等于“库存差额：-3 件”，登记原验证证据 PASS，真实原回合完成及资源释放。实际原负责人接受真实子任务通知后派发具体独立 reviewer。
4. Reviewer 独立真实 M14 Task e0e3105d…，不同 actual session/cwd，与作者及负责人均不同；真实读原卡及当前原交接，提交真实评审报告 V1 41299a65…，其自身 target 段机械原判据核对 PASS（原验证执行事件存在），**未完成证据登记和针对作者的独立评审判决**。实际模型多次在已读必要资料后又调用 current 重置当前读取周期，宿主正确阻断，未伪造通过；超时发生在该评审尝试仍 active/资源 claimed。整体没有 review receipt、没有 delivery、没有软件实测或最终验收。真实 160 条逐材/作用前回执，不作正式用例数量。
5. 窄代理113个实际请求：qualification25、preparation12、work-execution76；全部105个 HTTP200 的 SSE 都观到完整传输及 message_stop，8个HTTP400是原执行器请求被拒且非SSE；本次慢于预设整体15分钟并非能据此宣称上游中断。实际费用/原生token未核，5原宿主管理回合有终态结算，原复核回合已发行未结。
6. 原测试驱动到整体有界超时后请求 App 正常退出，45秒未取得原进程退出回执；fallback 结束了原 App，检查发现原2个隔离原生进程仍活动，**不是正常退出 PASS**。代码核对显示活动任务有原生同步退出确认而该驱动未接受/取得实际系统对话框回执，故不能归因于产品正常确认后的清理缺陷；需独立准确系统/恢复复验。[实际物理资源观察](DEV33a-real-app-continue-run/resource-observation.json)、[两原 PID 出生身份/原 group 准确 SIGTERM 仅测试清收](DEV33a-real-app-continue-run/orphan-cleanup.json)，App/CLI/bridge/代理实证已释放；不改原DB、不把清收追认为业务成功，原 claimed/active 留给真实启动恢复核对。

## DEV33b 仅测试类型修正

DEV33a 冻结 Node tsc 初红仅测试读取 TurnRow 未声明字段。DEV33b 用真实原 SQLite 精确字段查询替换该测试表达式，生产输入/依赖完全不变。[冻结源](DEV33b-source-manifest.json) SHA256 9800214a4f8256285786adbd4b8f55333cfd573c88736b8ec71de39890b8c85c，337输入，336未变；[原包复用证明](DEV33b-package-reuse.json)，DEV33a 同包不重新构建。[最终 Node/Web typecheck](DEV33b-final/) 均0，[同一原 Work 测试文件 39/39](DEV33b-final/vitest.json)，先前冻结 162/162 仍为相应版本的实际证据，其余六文件未变。

[DEV34](../M17-M18_DEV34_20261208/README.md) 准确派发工具绑定精简模型须提交的协议字段，不改变当前全输入门；原失败原样保留。**新增整条正式 PASS 0**，按 [唯一正式账](../../执行与缺陷记录.md#a20-正式联合执行账) 逐层继续真实专业协作、项目权限、完整官方六岗和其它模型。[当前证据清单](manifest.json) SHA256 424026c84fb48277981f58846056f67b56122dedb79ec9af19535a66ad8bf333，89 项；无真实凭据、整库或私有原生日志。
