# AR_DESIGN_A1 v1：本地草稿保存技术设计

## 基线、职责与状态
依据实际读取并核哈希的 AR_SPEC_A1-v1.md（98edbdb8f3b1154c492ea21e504c6fa9b286c36b99b54a415abefcd7fded125c）、architecture-scope.md、经理技术合同 architecture 项、AR-DESIGN-R03 工作单及执行边界。AR_SCOPE 原始范围审查针对该规格 v1 为 PASS；它不是本设计批准。当前为主架构作者设计及机制实验完成，待独立架构师审当前完整依据；不是正式实现、代码审查或 QA 验收通过。未读取准读清单以外的引用原件，不用引用摘要冒充原件证明。

## 选型与表示
选择同目录临时成果完整写入并关闭后，以 os.replace 提交到指定目标。直接 wb 覆盖虽依赖少，但打开即截断旧稿，无法满足 E-AR-05；所选方案增加一个临时文件与提交步骤，以失败前不写目标换取旧稿保持和清楚可测的提交边界。仅 Python 标准库，无全局草稿缓存、数据库、UI 或自动目录创建。
文件存原始内容字节，不加 JSON、头部或自动 BOM。使用二进制读写，content.encode('utf-8', 'surrogatepass') 与相同参数 decode 配对；不修剪、规范化或转换换行。普通 Unicode 使用 UTF-8；为规格的任意 Python str 保留孤立代理码点，surrogatepass 字节可能不是严格 Unicode UTF-8，不能宣称通用文本编辑器互操作。空稿为存在的零字节文件；缺稿为目标不存在，二者严格区分。

## 公共 API（交研发的约定，尚未生成正式模块）
文件 draft_store.py，Python 3.11+，仅导出以下业务函数：
- read_draft(path: str | pathlib.Path) -> str | None：读回精确原文；FileNotFoundError 对应 None，不创建任何文件。其他 OSError 原样抛出；不将权限或其他读取异常当成缺稿；非法存储字节的 UnicodeDecodeError 原样报告。
- save_draft(path: str | pathlib.Path, content: str) -> None：成功完整替换并返回 None；失败通过异常报告，不返回成功标志。先 isinstance(content, str)，非字符串抛 TypeError，任何文件 I/O 前拒绝，不隐式 str() 转换；然后检查 path 为 str 或 pathlib.Path，否则 TypeError。接受 str 子类。读函数也先校验 path 类型。
调用者提供获准隔离目标及已存在的父目录，串行使用；不自动创建父目录，不访问其他根，也不把这两个函数冒称安全沙箱。已有目标仅是本样本生成的普通文件；并发写入、软链接及恶意路径不在当前合同内。返回字符串或 None，无可变内部引用。

## 保存流程、错误及清理
1. 校验类型，将内容完整编码到内存；编码阶段未触碰目标。
2. tempfile.NamedTemporaryFile(mode='wb', dir=target.parent, prefix='.' + target.name + '.', suffix='.tmp', delete=False) 创建唯一同目录临时文件；记录本次确切路径，不靠目录通配删除。文件创建失败直接报告 OSError，不写目标。
3. 在文件上下文中调用 _write_payload(stream, payload)，完整写入；写入数必须等于 payload 长度，否则 OSError。退出上下文完成缓冲刷新并关闭，再进入提交；写入/刷新/关闭失败都不得调用提交。
4. 调用 _commit_temp(temp_path, target_path)，其正常实现只执行 os.replace；无预先删除目标，不用跨目录复制替换。仅其成功返回后设置 committed=True 并返回 None，不再执行可导致成功被误报失败的业务 I/O。
5. 未提交且已记录临时路径时，在 finally 关闭文件后 unlink(missing_ok=True) 清理本次路径。正常提交后源临时路径已被 replace 消耗，无需清扫目录。不能删除目标、其他尝试或无关文件。
普通写入及提交前 OSError 清理成功后原样传播，旧目标字节不变；无旧稿仍不存在。E-AR-05 的受控异常前提是清理本身可正常完成。若清理也真实失败，不能声称已清理：报告清理 OSError，保留原失败作为异常上下文与确切临时路径供诊断；此双故障未实验，不扩大为无条件清理保证。提交成功后故障、崩溃、断电及恶意外部修改不在旧稿回滚保证内。

## QA 可执行受控异常缝
正式模块提供两个私有模块级助手，不扩公共 API：_write_payload(stream: typing.BinaryIO, payload: bytes) -> None；_commit_temp(temp_path: pathlib.Path, target_path: pathlib.Path) -> None。save_draft 每次运行时解析这些模块级名称，不用默认参数预绑定，便于 unittest.mock.patch。
QA 仅在自己获准虚构目录 patch 助手：写入前直接 raise OSError；或写少量 ASCII 字节并 flush 后 raise OSError；或在 _commit_temp 内观察临时成果完整、目标仍旧稿后，在调用 os.replace 前 raise OSError。记录异常类型、目标字节 SHA/长度及目录差集，finally 恢复 patch。不可在 replace 已执行后抛错来充提交前异常，也不可制造真实权限拒绝。实验中的 write/commit 参数仅是小探针注入方式，不是公共保存参数。

## E-AR 技术验收约定
- E-AR-01：目标不存在，read_draft 返回 None，目标及目录清单不变。实验 S01 已观察机制；正式 API 仍由 QA 执行。
- E-AR-02：依次保存空串、多语言/emoji/组合字符、CRLF/LF/CR/NUL/BOM 及孤立代理码点；读回严格等于输入，磁盘字节等于约定编码。实验 S02–S04；重启/重新调用读取不得依赖进程缓存。
- E-AR-03：先用公共 API 保存长旧稿，再保存短新稿及空串；只读核新字节、长度和返回内容，不残尾，临时文件消失。S05–S06 是机制实验；QA 必须通过真实最终 API 建立旧稿，不能以探针初始写文件代正式验收。
- E-AR-04：旧稿与缺稿两种前置下，None、bytes、bool、整数、list、dict 拒绝为 TypeError；目标和目录无变化。S07-0 至 S07-5、S08 实验有对应观察；QA 补各类型缺稿组合及 path 类型检查。
- E-AR-05：分别执行写前、部分写、提交前受控 OSError；已有旧稿以读回和磁盘 SHA/字节数核完整保持，缺稿仍 None；本次临时文件清零，无关哨兵文件保持。S09–S13 已观察两种前置的关键故障与清理；QA 补缺稿写前及哨兵回归，不以本作者实验代 QA。

## 真实实验依据与观察
证据根：/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/execution/AR_DESIGN-v1
architecture_probe.py 是本作者实际执行的小型机制探针，不是最终研发交付；architecture_stdout.txt 是未改写原始结构化输出，architecture_stderr.txt 为真实空 stderr；architecture_run.json 记录实际 argv/cwd/解释器版本/时间/returncode 及输入与三文件实算哈希，四文件定位与哈希见 executionFiles。
实际 /usr/local/bin/python3 -B，3.11.9，2026-12-07T07:40:49.882219+00:00 至 07:40:49.942030+00:00，returncode=0。21 个场景均符合各自预先判定的预期，其中直接覆盖 3 个比较、所选方案 18 个机制检查；不是 21 条业务或 QA PASS。
D01 直接覆盖成功。D02 写前注入 OSError 后旧稿变零字节；D03 部分写失败后目标只剩 AS，证明直接覆盖不满足保持旧稿。S09–S11 抛 OSError 后旧稿 before/after 的字节数、SHA 和内容一致；S12–S13 失败后仍缺稿。故障缝观察到每次一个临时文件，返回后全已清理；提交前临时成果已写完而旧目标尚未改变。S01–S08 对缺稿、空串、Unicode、替换及拒绝有真实观察。全部虚构场景清理后 scratch 根已删除，输出目录只剩四个获准证据文件。

## 影响、限制与接续
仅影响这个独立合成样本，未修改生产、冻结输入、其他角色、Git 或配置；没有网络、外部操作及真实异常触发。无迁移旧格式任务；未测试并发、巨大文本、fsync、崩溃/断电持久性、真实 cleanup 双故障及原子操作的所有平台特性。同目录 replace 的选择已在本机普通运行观察，不外推平台全覆盖。实际模型 effort/session 未暴露，不能自证目标配置已执行。
接续：独立架构师审设计 v1、当前规格/经理门及四份原始证据；合格后研发独立实现与自测，再由同一独立架构责任者审真实代码，产品核 QA 业务覆盖，QA 独立实际验收。主架构作者不代签任何独立门。可复用经验候选：先验证截断和提交边界，再承诺旧稿保持；只作为本次证据支持的候选，不写共享配置或记忆。
