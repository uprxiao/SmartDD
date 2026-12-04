# M18-T02-HOME：Bot Home / Memory / Skill 引用边界定向技研

## 冻结与层级

同轮冻结 `../input/freeze.json`：M18 R0.1/T0.1/A0.1（T0.1 SHA-256 ca45a11993ad9d668c1cbc05b53f50e79d4f8921d8766f2ba49d61c202e76347）、M17 T0.19。关联 BOT-03/04/05/09/11/12，B-A07/11/12/14 的可隔离候选原语（尚未验证真实 native/宿主/App，不计正式通过）。旧 BH01–07 仅单 owner 同 FS；本轮补实际双 OS 进程并发、实际故障退出以及重开、授权逐动作和真实 Skill 文件引用摘要。

**实际执行层级：** Python 标准库 SQLite、真实私有同一文件系统、真实文件 stage→rename、真实多进程与进程退出。所有 BotId、私有资料、模板、项目、Skill、ACL、人工批准、时钟、角色标记均是温和任务合成夹具。无真实模型/外部调用/日常资料/用户数据库/业务写入。没有正式 Bot、真实M14/17执行、生产迁移或正式 DDL。尤其同一OS用户下的两个目录、0700/0600 权限、候选接口拒绝均**不能证明 OS 沙箱或实际 Agent 上下文隔离**，另需真实权限/角色和 native 加载回执。

## 候选机制

- 私有数据路径 `home/<stable BotId>/revisions/rev-n` 由已核 Bot ID 对应，显示名仅资料。各修订有真实 identity.json / memory.json / manifest.json；记忆项含稳定 entryId、scope、source、verifiedAt、updatedAt。用户审核是独立夹具 owner 批准表，绑定提交摘要；候选草稿、文本中的许可声明不能授予权限。旧修订只读且真实内容经过校验；当前版本不可确认时阻塞而非凭空生成。
- 独立 project ACL/table 与私有 ACL；每次读取/写入及恢复新版本前重核。项目共享内容在项目文件，未复制成私有记忆权限；同一项目授权撤回后此前历史仍不能用来执行新动作。测试只操作私有合成文件。拒绝未知记忆结构字段是数据合同示例，不是秘密内容检测工具，也不承诺任意文本不会含秘密。
- SQLite journal 先按 expectedRevision+expectedDigest、唯一 pending Bot thread 和明确 owner 批准保存 prepared；当前目录保持旧有效 revision；之后同一 FS 写入新 stage，经文件内容 SHA/明确所有者和 journal 核实后 rename 新版本目录，再事务提交 immutable revision 和 current 指针。DB 和 FS 不在一个原子事务。本候选采用**增量不可变版本目录**，不是确认的正式目录/DDL。旧文件绝不被新提议覆写；未核对的 stage/final 保留为 blocked，不能自动猜测/删除。后续如何由用户处理 blocked 后悬置目录或开启新 revision 仍需产品/技研决策。
- 实际两个 OS 子进程争用：第一准备事务持有 BEGIN IMMEDIATE，第二执行实际尝试观察 SQLite BUSY；第一提交准备记录后暂不激活，第二见 busy-prepared；第一提交新版本，第二重试旧版本得 CAS conflict。此为受控可复验交错顺序，而非依赖 sleep。
- 四个故障点分别在子进程调用 os._exit(61/62/63/64)：journal commit后未创建文件；stage实际写入后未rename；rename后未DB激活；DB更新当前指针后但未事务提交。父进程等待真实退出，再重新打开 DB，核原版本仍可读取及 journal/state/文件存在状态，恢复只在原文件完整且当前授权仍有效时提交一次。不是系统断电、硬盘故障或任意多宿主持久性保证；生产 fsync/目录和完整回收策略仍待验证。
- Skill 候选读取真实 registry 文件，绑定稳定 ID、revision、scope、内容 SHA，单独强制项目 rule 且区分 Bot 通用、Worker 节点方法（主/辅以合成 node ID 表示）；旧冻结计划 marker 保留明确内容及 digest，新版本需明确引用，缺失/漂移阻塞。此 marker 不是 M17 Attempt/真实模型消费，项目强制规则的真正执行、原生Skill排他加载/权限仍需实证。

## 本轮实测

- 初稿14/14（initial-v1/ 保留原始 pass）；追加缺少强制 Skill 实体文件、权限撤回发生在 rename 后恢复的负例。
- 当前 16/16 两轮独立；独立 replay.sh 新目录再两轮各16/16，全量规范化 JSON 一致（只归一真实 PID，保持其余证据，包括内容 digest、exit code、元数据完全一致）；见 result-001/002.json、repeatability.json 和原始 stdout/exit。每组使用独立新 DB、integrity_check ok / foreign_key_check=0。
- 当前每轮 H04 两子进程均正常 exit 0；H05/06/07/08/09/10/16 各真实故障退出子进程（故意 exit 61、62、63、64按注入点）；退出码和实际文件/DB 状态保存在 evidence，非测试异常，也非假装系统断电。所有自己创建的 DB/WAL/SHM/目录已清，原始结果和源保留。

| 编号 | 实际候选证据 | 映射 |
| --- | --- | --- |
| H01 | 同显示名不同稳定 BotId，实际私有目录/文件模式，独立记忆，授权共享项目相同；交叉私有/非本项目拒绝 | B-A07/14 |
| H02 | 未审核草稿不提交，错误 owner/摘要拒绝；实际新修订和旧文件历史保持、来源/时间和 stale 标记，未知结构字段拒绝 | B-A07 |
| H03 | 实际合成项目先获准写读，撤回后重试拒绝，另一授权 Bot 所读文件保持，私有读取也实时检查；过去记忆不授予权限 | B-A07/14 |
| H04 | 两实际 OS 进程/SQLite BUSY；同 Bot 两有效批准写入竞争仅一个 prepared→committed，另一个 pending 阻塞后 stale CAS conflict | B-A07 |
| H05–08 | 四独立 DB、真实 child 退出的 journal/stage/rename/commit 断点；原已确认版本保持，核正确文件再恢复一次 | B-A07 |
| H09–10 | 实际不匹配 stage/final 被阻止，旧版本仍当前，保留未知文件（不自动删/激活） | B-A07 |
| H11 | prepare 后撤回私有写许可，实际 finalize 阻塞，无新文件；恢复权限不能复活旧 blocked | B-A07/14 |
| H12 | 模板更新不覆盖已编辑真实 Home/其他Bot；停用后新 marker 禁止，既有 marker 和归档历史文件保持；非真实取消/Run测试 | B-A07/12 |
| H13 | 实际 Bot通用/Worker节点/项目规则的内容与 stable ID/revision/digest；同名不混淆、错 scope 拒绝，显式新版本才能冻结，旧内容保持，内容篡改和项目撤回阻塞 | B-A11/14 |
| H14 | 活动已确认真实文件丢失，读取与更新阻塞而非伪造，无影响另一 Bot | B-A07 |
| H15 | 强制项目 Skill 的真实必需文件丢失，重复Id/非法角色枚举阻塞，既有冻结计划不被重写 | B-A11 |
| H16 | 真实 rename 后进程退出，权限在恢复前撤销，未确认 final 实物保留，旧 current 仍有效，不凭旧授权激活 | B-A07/14 |

## 剩余边界

需要正式验证实际 M18 Home/Memory 生命周期及目录方案、项目/私有授权的真实宿主身份、真实 Agent/Worker/原生 Skill 隔离和实际消费回执、Bot 模板升级/归档/停止 Run 的真实业务接线、跨存储及多宿主恢复、系统断电、实际时钟与长期记忆保留、打包 App。Skill marker 和 ACL 为测试 fixture，不可当成正式安全证据。M17 正式基础仍是 M18 依赖。正式通过仍=0。

复验：仅在私有目录运行 `./replay.sh`（归档副本先拷贝独立临时目录），自动新建独立 runtime、运行两轮并逐值比较，结束清理所创建路径。
