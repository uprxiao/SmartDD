# DEV99（2026-12-09）· 普通任务的原生 Skill 目录与撤回

继续验证 M13/M14 普通任务与 M17/M18 共用能力。现行需求 A2.0、M18 B064 原三步骤及其验收层级不变。当前只独立核准普通 Codex 0.173.0 / macOS arm64 的实际 Skill 目录发现合同；不是通用应用适配器、受管角色/软件工作流、真实模型消费、MCP/CLI 或原生文件权限资格。

## 四组实际原生目录证据

所有实验均使用新私有根、独立 HOME 与 CODEX_HOME、真实本机 Codex 官方 app-server stdio；没有账号读取、provider、thread/start、turn/start、模型或原生命令。范围为合成的文档方法及其自身链接，未接触日常 Skill/项目数据。

| 新实验 | 原实证与结论 |
| --- | --- |
| [基础目录选择/撤销/项目](native-directory/discovery/result.json) | 实际 0.173.0 原生发现本项目/用户方法；显式 extra root 加载后唯一出现，清除后消失，另一 cwd 不见本项目。未选方法不见，原四源文件 SHA 不变。 |
| [现有普通 Skill 链接](native-directory/links/result.json) | 对用户/项目本方链接及本次显式私有链接，真实 native 返回原文件的 canonical path；移除本方三链接后新原生进程不再发现，三原文件字节不变。 |
| [强制当前目录与既有 standalone 配置](native-directory/guards/result.json) | 实际 forceReload 参数能重新发现当前目录变化；既有通用任务隔离配置使原 project 方法 disabled，用户方法仍 enabled。 |
| [实际 scope 字段](native-directory/scope/result.json) | 当前官方返回要求 cwd/skills/errors、实际 repo/user 分类；即使原生返回 canonical 路径也能识别 repo 方法。 |

[官方本机生成的 schema](native-directory/discovery/schema/) 与各驱动、原合成 fixture 均只存本次验证必要内容；[七个准确原进程释放](native-directory/process-release.json) 全部已退出。未归档任何原生数据库、账户/认证材料、日常目录或完整模型载荷。

## 最小生产接线及相关回归

- 与全适配器的已有 verified 门分离。只有已证精确版本/平台、普通非只读且显式已选的 registry 结果可走原 M13 的普通 Skill 投影。未核版本、受管 Work、只读/纯文本、未选方法不由此获准；MCP、CLI、宿主应用和原项目权限门不变化。
- 对原已选 ID/name、投影原目录、native 实际 canonical 或 lexical 原路径及物理文件（稳定 fd、真实文件身份、SHA256）逐项核对；完整目录须精确 cwd、0 errors、唯一 enabled 对应。独立保留通用任务对 repo scope 的排除；不按文件名或旧缓存误认。无通用技能正文/工具访问授权。
- 原生线程打开前和后续显式新输入前用当前原生 forceReload 及当前选择/文件核对；实际不符在 turn 发行前明确拒绝。已有进行中回合不被额外强制中止，原任务/收据仍按既有 M14 路径保护。事件明确写 `consumption: not-proven`、`authorization: unchanged`。只有本次所需的完整证明通过才带本次已选引用。
- [冻结 368 路径](source/DEV99-source-manifest.json)，manifest SHA `6416071dc72ab0ab2b613c39684cf63c41432ee5dc9736a91abbd7627f10f5b9`；[可恢复源码](source/DEV99-source-overlay.tar.gz)。九个本次路径已精确暂存，其他 index 原样。首次类型检查与测试夹具数据库提前关闭的红保留，修正等待原 turn.settled 并从真正 TaskService 入口核当前预发行失败、撤销后的新显式请求及无旧引用。最终[针对性10/10](controlled-regression/focused/focused-final.txt)，[冻结回归21文件，690通过/2跳过/0失败](controlled-regression/regression.txt)，双 TypeScript 检查均 exit0。
- [独立 Mac arm64 包核验](build/packaged-hashes.json)：严格构建 exit0，原生 smoke 6/6；ASAR `94b0283ec56a0abb15a9b4384ac1ed02c0c8c0f92ba4cd6c7d63220593f9403a`、main `0a76e83433881c6f5af869958e6a913646e75a3d62c50c7a4b110f7556d6926d`，23 main/preload 文件对照只 main 改变，renderer/原生 helper 不变，所有冻结输入与暂存精确匹配。无安装、发布或升级日常实例。

## 原合同边界

目录发现本身不等于模型实际读了方法，更不等于专业完整方法包的附属、版本、受权消费及 native ACL；不能仅凭目录将 M17 A070–A074 或 M18 B064 等整例提前记绿。旧 DEV92 的原单次已受理 held／原中断历史不重新派发。

## B064 真实 App 首次执行：本地夹具红，但原生正文加载已证

使用上述精确新包、全新独立 HOME/userData 与单一合成纯文档 Skill，真实全局 Skills 原控件纳管，创建真实普通 S。实际原 run/binding/turn 先取得目录回执 seq14 与预发行重新核对 seq22，原发行 seq23。

- [原生实际正文见证](B064-actual-E/first-red/evidence/first-native-body-witness.json) SHA `c66d21636befa3b9267736ecad88705e3d21f1f476b1c727392e65dd3cb2880c`：原 native 实际记录的三个 user item 中，环境和原宿主提示完全吻合；真实 Codex 自行追加了一个唯一准确的 `<skill>` 原生 user item，name/path 等于本次原 canonical 源，包含原 389B 完整合成正文（SHA `b7a2b9d313b162006e83a2a2394e67264ada4b6282e31f56dd0016c302c12d57`）。正文唯一 marker 不在原宿主提示内；[协调者独立原字节核对](B064-actual-E/first-red/coordinator-body-crosscheck.json) 同结果。实际原生自动读取、追加所选文件得到直接证据，不需通用工具或新权限。
- 首次固定本机响应守卫错误假定仅两个 user item，额外的准确原生 skill item 触发 `unexpected-exact-ordinary-input`。原 S 确切失败，固定回复 0、工具 0、外部供应商 0；原后续取消或 R 未执行，不能称完整用例通过。只归档当前合成片段及原整 rollout 的摘要，不存整个 native session 或模型载荷。
- [独立关闭及原保护](B064-actual-E/first-red/evidence/independent-first-closed.json)：170 表，原 132 预列文件／普通文档保持；18 安全计数为 0、39 leases released；精确原 App/native 退出、无 holder/WAL/SHM/旧监听。原纳管与原 S 单次失败事实保留，不重开或重新派发。

## B064 全新独立正式复验：原 I/E 三步完整

本次只修正外部验收驱动对实际原生输入结构的判据，不改生产源码/包或原验收预期。用首轮真实原文 row7/9 作红绿回放；第二轮固定正向合同必须严格为环境、准确原宿主输入、准确唯一 `<skill>` 原生正文三项，错误字节/来源/额外项/额外工具及撤销后仍存在原方法均拒。静态 20/20；全新唯一根，原首次 S 未重开或重发。

- [新隔离真实 App 原结果](B064-actual-E/final-pass/actual-e/root-result.json) SHA `c5ca25e1f0205d7727bfdba10cfaef8b26f2382bd3697210a7992775a36adfa3`：9/9 observed-pass，37 次真实 UI 输入。真实全局 Skills 纳管、S 原生当前目录与预发行回执、实际原用户任务完成、真实取消纳管、全新 R 原生目录不再有该方法、R 原用户任务完成、M16 原 disabled 入口、S/R 原历史全部通过。
- [真实原生完整正文与撤回见证](B064-actual-E/final-pass/evidence/final-native-body-witness.json) SHA `907afab874f252f8219b55297013be8ce75e6f1f39a9b013fc334ef181988113`；S native 自动读取原 389B 合成文件，以准确 canonical name/path 正文作为唯一第3 user item，原本机实际模型请求严格核该正文才允许一次固定回复；R 真正新的 Task/turn/native 仅两项、无该 name/body/path，10 个其他 native 目录条目正控且原源文件保留。两次精确原回复均 native 实际完成；[协调者独立交叉核对](B064-actual-E/final-pass/coordinator-body-crosscheck.json)。
- [独立最终闭库](B064-actual-E/final-pass/evidence/independent-final-closed.json) SHA `c87f4a12170ec1a48dd96742169ec5a0a2ea480e85221f4d5f4f25aa00ae9e79`：原 170 表、132 预列文件／普通文档和原 Skill 文件保护，21 安全计数0，40 本轮租约全释放，App PID43499 及四原 native 精确停止，0 renderer error、无 holder/WAL/SHM／监听。没有工具输出、真实外部供应商、Bot Task/Work 或额外触发。
- [原 B064 三步骤逐项裁决](B064-actual-E/final-pass/evidence/adjudication.json)；6 项先前实际证据 SHA 与当前档案精确匹配。步骤1 已复用 DEV91 真普通问答、DEV97 真普通父子委派和双通知，当前两任务仍无 managed owner；步骤2 M13 既有真实 Registry/Projection I 与本轮真实选择、正文、完成、取消和新任务 E；步骤3 DEV71 原允许定时真实继续、当前真停用入口及无 occurrence/notice/manual or Bot trigger。[M13 五核心/M16 33 输入同源](B064-actual-E/final-pass/evidence/source-continuity.json)。不为新 Bot 触发非批准定时。

**B064 原 I/E 完整通过，新增唯一正式用例 +1。** 真实原生读取及传递原普通选中 Skill 已证，但固定本机两回复不证明真实外部模型自主理解；不外推到 M17 专业多文件包、受管 native/ACL、真实供应商或工具权限。A001 已在 DEV97 通过，不重复计数。首红与最终绿[安全白名单](B064-actual-E/archive-whitelist.json)，两独立根已释放。

## M17 优先：A064 两 Work 与普通 M14 任务互不串扰的独立 I

独立执行者在 DEV98 确切冻结生产源码、全新私有合成业务夹具运行两个真实本地宿主测试 worker，使用同一物理 SQLite 的原 Work、原确认稿、原 Task/turn、原 admission、预算及队列。临时受控载体不是实际专业 Profile/原生资格，真实资格持久化为 0；没有实际 App、外部模型或运营数据。

- [原分层裁决／原四步](A064-controlled-I/final-I/evidence/A062-A064-independent-scope-review.json) SHA `5b5e2a8db578c4a20b40d120ce41adf03d3da9ffd935f4ff463479eafc00f868`。原两个 Work 确切原活动资格、一条已 claimed 但未发行、一条自然 queued，独立 O 已受理未发行；新 worker 实际恢复等待，超过一个协调周期均未自动派发。
- 真可信 controller 只继续 W1，原 child/Attempt/admission/budget 精确沿用，W2 与普通 O 原行摘要不变；W2 独立唯一待领目标真取消、未发行，W1/O 不变；普通 M14 原 cancel 服务只取消 O，原两 Work 未串扰。[最终独立受控闭环](A064-controlled-I/final-I/evidence/A064-05-final-safe-controlled-closure.json) 与[最终闭库](A064-controlled-I/final-I/evidence/A064-final-close.json)，原两个实际 worker 40185/41413 exit0、同 inode 437436706、各自主物理关库且无 holder/sidecar，两轮协调者实际独立观察均吻合。安全计量/未知/实际供应商/native probe 为 0。
- 两次前置测试夹具红（普通 O 前置触发了本不应执行的待验逻辑；外层误要求自然排队的 W2 调用 mock kick）保留原日志与只读关库；未重开／重发旧根。最终用实际生产队列、原收据及原真实 service 判据，不以 mock 调用冒业务。原四步骤均受控 I 绿；DEV99 受管路径相关19/21输入一致，另两处仅本轮普通 Skill 独立核对，不给受管新资格。

**A064 正式仍部分。** 新受控 I 已补，真实现行 F1 原生资格和 W1/W2 同轮打包 App E 未证；DEV70/71 已通过的旧普通 E 不重复。“真资格不具备时正确拒绝”不等于正向实包继续。**A062 仍部分**：同原真正受管作者跨宿主终止的可读 native 历史及真实恢复仍缺，不以 A064 受控恢复或 DEV97 普通原生握手替代。独立证据白名单 [42 件](A064-controlled-I/a064-safe-evidence-whitelist.json)，不归档任何实际 SQLite／本地账户或完整 native session。 四份已核合成测试日志以仓库证据正文 `.log.txt` 保留原字节，[原路径映射](A064-controlled-I/archive-path-map.json)。
