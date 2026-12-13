# M17-A107 独立测试工具与原报告字节补验

2026-12-09，feature/0.1.8。使用生产 software-test-observation/native-command-observation 的原源码，冻结 Git 提交为 8acea80a7f27a85499dd20c9b18f88c815c0c067。独立 Python 进程实际运行了原合成 invoice 候选 f89125a50c3275c640cd0ddf1cf63785a0bed7a6 上的 QA oracle。工程身份、原 Codex 观察封装、不可变签发权威均属受控夹具。5 个真实子进程全部收尾，7 项评估断言通过，正式新增通过 0。

原 DEV09 已覆盖 Markdown、Unicode schema、空输出和找不到可执行文件。DEV103 覆盖原 Codex 字段身份、截断与完整回执的受控 U/I。A033/A041 先前补了真实 Python QA、scratch 缺失补齐、不同版本和真实负断言。本轮补以下实际区别。

1. 同一个已存在且已验字节的实际解释器，执行同一个冻结报告进程与用例。在私有查找目录缺唯一确切依赖包时，真实 ModuleNotFoundError、退出 78，评估 BLOCKED。只恢复原依赖包的准确 SHA256 字节，同清单、命令、cwd、候选、用例及解释器，再运行退出 0。两轮原 stdout/stderr 都保留。
2. reporter 把实际原报告中的一个 Unicode 标量切在两段 stdout 中，以 stdin 字节确认第一段已被宿主读到后方写出第二段。原流含中文、emoji、双引号与反斜杠。以每个实际 chunk 分别解码的错误结果送入当前 production assessor，得到 UNKNOWN。直接用同一实际保存的 Buffer 拼合，严格 UTF-8 解码后得到精确原报告并 PASS。纠正阶段没有重跑进程或改输入判据。
3. 实际 reporter 提前截断并退出 0，当前评估 BLOCKED；明确标记未完整采集的观察变体保持 UNKNOWN。实际完整出口为错误 schema 时即使退出 0 也 BLOCKED。固定负用例真实断言失败，并生成精确合格的 FAIL 报告，实际退出 1，评估 FAIL。

生产仍无可信软件测试签发者、真正宿主授权的不可变验证器、真实独立作者／QA 的原生运行边界，以及现场原生策略的合法读写正负。此次只补小范围 I 工具与解析器的实际输入。未启用或模拟正式 ACL、无需重开任何旧 Work 或外部请求。

原字节、分块 base64、实际命令和 argv 摘要、Python 工具链、退出码、前后快照和健康检查均留私有 evidence。报告来自普通本机 Python 单元测试；编译前置系统打印的 xcodebuild 沙盒缓存告警属于工具诊断，原 5 个目标进程的独立 stderr 和退出码保留。探针用的依赖副本已清理，保留可复验原依赖包、runner 和证据。

独立失败进程的原 stderr 保留为 [Base64](evidence/business-assertion.stderr.base64)，以便保留末尾空行。解码后 SHA-256 为 `707a9f5b216b593b8e89887131a6fcf91321120123025eb46ead3ff7d1db2cb7`。
