# DEV38 独立文档实际质量判据及原任务返工（2026-12-08，软件回归完成／真实供应商前置阻塞）

原批准 R1.0/T2.0/A2.0 与 B0.12 保持，不新增独立软件执行工具。前一轮真实四岗文档正向交付及原任务 UI 见 [DEV37/37a](../M17-M18_DEV37_20261208/README.md)。

## 缺项及本轮实现

此前限定真实文档运行器仅允许独立维度复用作者的同一固定文本自测判据，使某些合法内容复核无法使用与作者自检不同、由当前已确认计划指定的独立事实判断。实际独立复核应能在作者自测通过后发现当前版本问题，而非必须用同一个判据再次自证。保留原候选拒绝[红测](DEV38-independent-document-red/tests.txt)。

- 冻结候选计划检查的可选 `documentChecks` 精确指定每个独立维度与被审当前非实现产物的固定文本判据；在实际预检、计划封存和当前合同 digest 中带入。拒绝遗漏或错维度、错产物、无效模板段、自审、冒充软件实际测试及实现产物检查；不将作者自测结果直接记为独立复核。
- 实际审核权限、原成员、同一原输入版本与完整只读当前门保持；由宿主读取真实封存原件、执行单独确定性核对、保存原操作与 digest，明确 FAIL 不可经模型自报改 PASS/BLOCKED。旧无独立字段的历史合同按原判据核实，不改旧冻结文本、历史结果或原 digest。
- 宿主原交接、实际当前 MD 与现有计划条件展示独立判据（不增加新页签及原型改动）。新本地实际 SQLite/文件/M14 合成角色夹具逐步证明：作者独立的自身检查真实 PASS；独立 B 对冻结当前文字 V1 实际 FAIL，旧 B 报 PASS 被拒；原 A/原 B 的同实际 Task/绑定用新回合及真实新文档 V2 返工、独立 PASS；V1 原字节及明确 FAIL 历史保留，旧版不能代新证据；下游使用 V2，受控原业务交付门通过。旧同判据合同及原错误作者字节 test 仍绿。**这些是实际宿主软件和受控 actor 的 U/I，尚非真正外部模型返工。**

## 回归及精确构建

- [初次失败](DEV38-independent-document-red/vitest.json) → [三个直接判据复验](DEV38-independent-document-green/vitest.json)；[含六负例和真实组件显示的专项](DEV38-targeted/vitest.json) 10/10。首次 TypeScript 检查发现测试调用私有 helper，保留原型检查红，改用精确公开原版本历史查询再冻结。
- [冻结源码清单](DEV38-source-manifest.json)／[覆盖归档](DEV38-source-overlay.tar.gz) SHA-256 `4e721f0f2b970091df51fb4ce3b6feb4145be560bd118c6c7310c7acccc5a36d`。冻结源 Node/Web 两类型 0；[六组回归](DEV38-frozen-regression/vitest.json) 207/207（不是 207 条正式用例，原合同仍 187）。
- [实际 Mac arm64 构建](DEV38-build/output.txt) 和六项原生 smoke 均通过；[二进制哈希](packaged-binaries-sha256.json)，asar `4af0094f7a81566ee4a923271dc232999b92ec0a1f93a15965cfaf8bcff896a2`。十个源文件已按用户要求暂存：[逐项目录](DEV38-source-index-check.json)，342 完整源码/资产 index 哈希一致、其他现有暂存未变。
- [Bot/M14 较广回归](DEV38-broad-bot-m14-offline/vitest.json)：同一冻结源 20 文件、652 通过/3 既定跳过、0 失败；先一次隔离 Corepack 启动因网络缓存不可用，[原环境失败保留](DEV38-broad-bot-m14/tests.txt)，没有开始软件测试，改用本机锁定的 Electron/Vitest 入口离线执行。三个跳过中两个实际本地 Git 子测试已在六组 207/207 内另行通过；第三个条件计时测试[单独开启复验](DEV38-m14-wall-clock/vitest.json)，实际 FIFO 等待 61056ms，产生一次效果，领取时完整 60000ms 执行预算，[实际时钟证据](DEV38-m14-wall-clock/wait-evidence.json)。同 655 条较广子测试的全部原条件分开覆盖，非一次 655/655 运行，也不代表正式多 Work 的真实模型高压队列。
- [M13 Skills/M16 定时及相应旧工作区回归](DEV38-m13-m16-regression/vitest.json)：同一冻结源 13 文件、180/180，通过实际本地能力目录、投影、技能页与定时配置/存储/工作台；独立 HOME、无实际供应商调用，不代原 B064 的 E/真实 Native 层。
- 独立第二软件执行者的工具会话未能继续，未取得此班额外独立软件结果，不充通过。

## 同冻结实包：只读实际候选计划页面补验（无真实模型）

为补此前新判据只有组件证据的缺项，使用单独私有受控候选：通过实际生产计划、团队和工作服务/SQLite 建立确认后的普通合成文档候选，明确 0 已接受 Work Run、0正式 Attempt／审核／成果、0账号或真实模型，所有受控准备任务均终态。此为实际页面的非被验收前置，不能冒作真实模型编排或原生返工。

- [实际新包操作及原字节核对](local-actual-plan-view/actual/result.json)：原项目入口、精确 Work、实际「计划」页；原确定性独立判据从宿主真实候选读出，实际页面显示原 author/reviewer 及准确目标 `one:out`、维度「准确事实」、`out / result` 准确相等、合成文字「纸箱数量：12 件」，明确不代作者自测或软件实测。候选检查合同与原计划 digest 完全一致。进入任务页应显示尚无实际派发回执，回计划同一判据与当前成员归属完全一致，三个实际 UI 子步骤通过；[截图](local-actual-plan-view/actual/01-exact-independent-condition.png)、[仅候选的任务页](local-actual-plan-view/actual/02-no-executed-task.png)。同一原私有主要业务查询全程及退出后逐字一致，无新增业务／供应商／实际运行。
- 首次驱动启动前对已关闭 SQLite 的只读模式错误，[原驱动红](local-actual-plan-view/driver.pre-app-read-red.txt)；验证为已 checkpoint 的 closed file 后改用 immutable 只读原件。第一次实际三个 UI 均绿，退出观察器固定 label 格式错误，原正常退出未证，准确 PID40254/监听独立释放保留；[原实际](local-actual-plan-view/first-actual-exit-driver-red/result.json)。仅修 label 不改生产，复用同物理根再验三个原断言及实际退出，PID41613 正常退出0、无 renderer 错、原 PID/监听均不存在，[独立清理回执](local-actual-plan-view/final-resource-release.txt)。已结束本轮 App；不计旧退出红为通过；只计同一局部UI的最终绿，不新增正式整例或真实供应商验收通过。[白名单](local-actual-plan-view/evidence-whitelist.json) SHA-256 `1f6d530afb35492ec84384925ab8dafc3400dc0b068a25cecf3df453a2c657f0`。

## 独立真实 App：原模型连接请求未取得响应，业务未执行

[独立实际报告及最小白名单](independent-A-actual-precondition/formal-status.json)、[实际操作原件](independent-A-actual-precondition/actual/result.json)、[资源释放](independent-A-actual-precondition/resource-release.json)。使用同一冻结源/实际包、独立 Profile，真实模型返工夹具只含普通合成纸箱计数。独立执行者已核预定的真实原作者自检、独立事实失败、原任务 V2 与独立复审合同和正式驱动前置，但实际本轮在进入业务前即停止：

- 唯一实际连接预检请求（Opus 5.5）于 2026-12-08 13:11:31 SGT 发出，370 字节、与前轮成功连接预检完全同 SHA。60 秒无上游响应，客户端取消、ECONNRESET；桥记录的 502 为本地传输错误，不是供应商实际 HTTP 回执。原作用／费用均未知。原客户端普通连接检查内部第二次尝试被本轮预设的硬守卫本地拒绝，未转发；不是新协议 Work 派发，不换键、不再次请求、不推断账单为零。
- 真实独立实际 App PID21466 正常退出0，原监听释放；私有 Provider、资格、Work、Run、Task、Attempt、产物及独立审核回执等全为0，没有进入独立返工业务，也没有取得真实 V1/V2 页面证据。驱动退出1及原连接失败现场保留。没有在本轮补计 A031/B038/B079，前班真正合成文档正向交付事实仍保持原证不变。
- 用户已明确允许独立测试 Profile 和原供应商，未设本轮硬费用上限；仅使用隔离合成材料。但原 GPT/Codex 订阅在独立 HOME 尚未登录，DeepSeek 订阅账单未能证实（见 [DEV30](../M17-M18_DEV30_20261208/README.md)）；Gemini Neon 原真实生成仍未证、Flash 未完成资格；本轮 Model Hub Opus 连接结果未知。必要本人登录／认证、安全与系统前台等集中留末，不重复申请已有授权、不读取/复制日常凭据。实际用量及账单未证保持未知。
- [归档清单](manifest.json) 覆盖本轮文件（除本说明和清单自身），独立执行者的[白名单](independent-A-actual-precondition/evidence-whitelist.json) SHA-256 `281062026543e3c0ce81df81c32246b44af54522b01d90eae2fa19cb90c356e3`，不归档独立库、原账号/凭据、真实数据或未获准原始供应商日志。

[唯一正式联合执行账](../../执行与缺陷记录.md#a20-正式联合执行账) 保留所有原层级和状态。没有正式软件原生项目写入、作者自测或真实QA通过结论；不安装日常应用、commit/push/合并或发布。
