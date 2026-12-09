# DEV32：宿主自产实际原生资格、真实群接线与接管失败

2026-12-08，`feature/0.1.8` 原 HEAD `e62c1a7f1`；M17/M18 R1.0/T2.0/B0.12/A2.0 不缩范围。用户批准独立测试 Profile 真实调用，所有输入为合成库存文本，没有真实业务或日常 App 数据。

## 实现

增加实际宿主原生验证器、原请求键及持久化原回执（0054）、主界面“原生执行资格”只读状态与显式实际调用确认，不允许设置、模型推荐、角色自报或实验 JSON 导入成功。只有实际 API Claude 宿主专用范围能够产生此资格；实际 Profile/模型/档位、native binary、环境、完整静态角色及精确宿主工具合同、自然/手动压缩、当前读取与原生恢复均须观察。旧实际 Profile/内核漂移保留原证据但不继续授权；未知请求不换键。此资格并不产生正式 Work 项目文件或外部工具/Skill 权限。

普通群接线：只有经核选定 Profile、实际私有 cwd 与准确 M14 Run/bridge 才能发行；原问题从 `wy_work_context`/`wy_work_input` 完整读，实际出站精确两个工具，不直接把动态原文混入静态角色或普通命令；未核实际读回执的答复保留在原会话，不作群有效答复。非此能力继续安全阻塞。共享原型 B0.12 原默认入口及历史保持，`&nativeQualification=1` 合成增量预览新确认/原回执面板，绝不实际调用。

## 真实原生证据（分层）

- [独立 A 完整报告](DEV32-A-native-profile-probe/formal-dev32-a-native-profile-probe-report.json)、[生产探针实际返回](DEV32-A-native-profile-probe/native-probe-returned-evidence.json)：直接实际 Opus/high API Profile，4 普通页、7 真实完成回合、25 原 relay 转发，实际 auto 403473→56955、manual 122198→2240、原生恢复、4 合成提交(-2,-1,0,+1)、12实际 SQLite 已提交回执与生产结果摘要逐条相符，2 原 native PID 正常0；无重发、无其他模型。该 A 是较早源码冻结，随后加强实际 generation、计数、通知、原身份和退出判据，不宣称同最终程序字节。
- [独立 B](DEV32-B-independent/coverage-dev32-b.md)、[最终定向](DEV32-B-independent/final/results/vitest.json)：真实本机 SQLite/stdio MCP/loopback 及受控原生事件；早期 34 项有 10 红，刷新 44 项有 4 红，最终受影响 7/7 全绿；缺原 exit/unknown 保留，count_tokens 不作为新的生成，原生/原回合/代次及证据关系严格核对。无供应商调用，102 精确 MCP child 和 11 本机端口均已释放。

## 实际 App 原入口及真实供应商

[DEV32 包哈希](packaged-binaries-sha256.json) asar `8e42d9799b4fa2421af4b833468bbc150300198b527e4aa53ce26ae7fe72e26c`，333 可恢复冻结输入，[清单](DEV32-source-manifest.json)/[覆盖档](DEV32-source-overlay.tar.gz)，6 native smoke passed，Node/Web typecheck0。

1. [直接实际供应商 Profile 前置初次红](DEV32-real-group/result.json)：隔离 App 未能保存 Profile，原 DB 供应商、密钥、模型配置、资格及任务数均 0。随后[只读/合成安全存储诊断](DEV32-provider-precondition-diagnostic.json) `safeStorage.isEncryptionAvailable()=false`、0 provider/profile、应用支持 ready、原 PID0。原发请求供应商 HTTP 结果未观察，不重发原请求；真实 macOS 安全存储/登录本人前置独立留待。两次诊断脚本 label 红按原件保留。
2. [公开合成测试存储/独立外部真实上游桥](DEV32-real-group-bridge/result.json)：**不关闭真实密钥安全保护，不向 App 或其存储交付实际上游 Key**。测试 App 的夹具只接受精确公开合成 token 和精确合成密文字节，拒绝其他值；真实授权上游凭据只在隔离外部代理进程；仅允许选定 Opus model 与消息/计数路径、不重试不跳转、实际记录 HTTP 状态；关闭后还原夹具。真正实际系统凭据层仍未通过。一次真实供应商设置预置 HTTP200、正式 App 的实际 project/team/lead Profile 前置保存。第一个无资格普通问题真实 `blocked`、0 Task/Work/资格。原驱动零行 SQLite JSON 读回失败，保留红。
3. [同一原根/原 Profile 续验](DEV32-real-group-bridge-resume/result.json)：不重复上述设置及被阻塞问题，真实 CDP 点击“验证原生能力”→[明确实际调用确认](DEV32-real-group-bridge-resume/actual-confirmation.png)→[实际持久结果](DEV32-real-group-bridge-resume/actual-qualified-profile.png)。用户看到原资格回执，SQLite 原 request `4cbf9f5d-1cf4-4f9b-9027-38cd6005c5c0` / digest `3330928e472d9a0b1e5275f5c6df39a425c3d8c3dab564fe87d2e85dd2f682d4`；**这是最终 DEV32 生产 App 真正自产资格**（真实上游+公开测试存储/桥夹具，非实际系统钥匙串）。4 普通页、7 native turns、auto 403371→56963、manual 122242→1470、同原生会话恢复、4 合成提交/12 实收据。自动边界后实际动作未读被拒再有新读取，`invalidatedPriorRead=false`（没有已存在完整同轮读；不声称这次撤销已有读）。外部桥记录 20 个 HTTP200、7 个实际 HTTP400（native 自身重试保留），无 guard reject，最后逐轮实际生成收据达到判据；不是账单。
4. 再由实际群界面发一个不同合成问题，建立真 M14 Task/turn、真实 native bridge/open、完整实际配置 receipt；**发行前拒绝，未向上游发任何群问答输入**。[真实失败和根因](DEV32-group-ownership-diagnosis.json)：M14 owner 与 M13 CapabilityRunRegistry 接管世代 ID 不同，安全门正确拒绝。正式资格并不意味着业务链已通过。原回合保留 failed、未发行，原成员占用需精确排空。驱动最后未取得原正常退出返回（记录保留），[原精确 PID](DEV32-group-process-cleanup.json) 已均不存在，实际 DB Run stopped、CLI/bridge exited，不冒称四段正常 App 通过。DEV32a 正在补实际同一 host epoch 和未发行终结收尾。

## 软件／原型及交付边界

- 初始定向 [414/416](DEV32-targeted/vitest.json)，迁移表清单更新与短物理 TMPDIR 确认。无 `out/` 的冻结复制追加组合 [577/666](DEV32-targeted-final/vitest.json)、89 失败只集中资源前置 `managed-client` / `task-capability-launcher`；补做 `test:prepare` 后较大组合仍反复超时，15 分钟按原 PID 收尾 SIGINT130，[保留未终结输出](DEV32-prepared-regression/tests.txt)、[原句柄/原因](DEV32-prepared-regression/abort-observation.json)，不称全绿。原型定向 [46/46](DEV32-prototype/tests.txt)，可恢复新旧原型文件在本证据目录，未用原型替代实际 App。
- [精确暂存](DEV32-source-staging.json) 40 个源/测试/迁移及 1 个原型增量，原其他 index 不变；333 源输入与冻结字节一致。不提交、不推送、不安装日常 App、不发版。
- 当前仅 Opus 本机托管原生资格及真实 App 的局部正向；正式 Work 私有/项目资源权限、实际角色专业接力/方法、其他模型及全部正式验收仍缺。正式 187 条分母、契约和层级保持，不新增整例通过。继续 DEV32a 原群根复验与后续真正 Work 执行权威。

[白名单 manifest](manifest.json)：只含限定合成测试、脱敏记录、必要截图、源覆盖和哈希；不归档实际凭据、原用户数据、原 Profile/会话 DB 或私有 HOME。
