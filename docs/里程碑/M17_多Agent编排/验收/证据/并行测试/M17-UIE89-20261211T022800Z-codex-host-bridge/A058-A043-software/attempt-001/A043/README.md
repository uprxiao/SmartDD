# M17-A043 独立核验

原 A2.0 U/I 用例维持「部分」。受控真 Git 延期判断及最终图可继续复用现有证据。正式软件 Work 仍需原生作者自测、实际独立审核，以及同一冻结集成提交上的正式独立 QA 授权和结果。

本轮用 I88 实包的 Electron Node 模式运行冻结源上的 6 项 A043 定向测试，结果为 6/6。确认了欠缺当前自身、前置或无责任者文件时拒绝延期，原 Storage 实际缺后续 Service 状态可记录为阻塞，独立成员及最终集成输出必须精确一致。测试使用私有真实 Git 夹具和受控语义授权。App 和系统窗口没有启动，也没有供应商或网络调用。

I83 文件逐项只读复核通过。D21 四份冻结输入、历史集成正反 Git 提交和树、两份 Git archive 以及 14 个实际存档 blob 的摘要一致。历史两个完整 28AC 结果的原始 stdout/stderr 摘要逐个校验，冻结反证 AC22 实际失败。三个验证器生产源的历史摘要均与 I88 源一致。历史报告只适用于原受控验证阶段和冻结业务材料。

最窄后续前置是使用正式软件 Work 的真实配置产生受管作者和独立审核的原回执，并形成自己的最终集成 SHA。当前预检服务只从受信任的主进程适配器获取验证配方。现有生产适配器只处理文档或只读工作，尚无软件验证配方提供方。复用原独立验证附件时应核绑定同一确认稿、计划、集成版本及 QA 成员修订。

本轮测试命令从私有 source 目录运行，设置隔离 HOME、TMPDIR、WILLYOU_TEST_CACHE_DIR、ELECTRON_RUN_AS_NODE=1、GIT_CONFIG_GLOBAL=/dev/null、GIT_CONFIG_NOSYSTEM=1、GIT_TERMINAL_PROMPT=0。将下列命令的 I88 实包和输出路径替换为已验包和本轮路径。

```text
/path/to/WillYou.app/Contents/MacOS/WillYou node_modules/vitest/vitest.mjs run src/main/core/bots/plan-service.test.ts --maxWorkers=1 --reporter=json --outputFile=/private/tmp/isolated-a043-vitest.json -t A043
```

只读核验入口是同目录上一级的 audit-a043.py，当前结果、包和测试源摘要在 result.json、baseline.json 和 vitest-a043.json。
