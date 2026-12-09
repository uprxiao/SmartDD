# M18-B002 离线合法模型引用前置交接

- 状态：READY。不是正式 UI 验收或任何模型/权限/native 资格证明。
- 真实生产 DEV15 272+19 manifest 全核，仅两私有测试文件。
- 真实 openManagedDatabase/协调门闩、54个生产迁移、实际本机 Codex 0.173.0 安装版本检测（无登录探针）、ProviderService.save 与 AgentService.saveConfig。
- 生产允许 exact canonical public-local preset 离线保存 manual target（Magpie 127.0.0.1:3425/v1）而不需要账号/Key。此端点从未被访问；模型明确 untested、checks/refreshedAt/secret_ref=null 或缺。绝不得将 preset hasKey 标记解释为真实密钥或供应商已验证。
- 同原物理 DB/gate 重开两次，真实 profile 与 model/effort、当前配置引用合法、随机伪造ID拒，referenceIssues 必须仍有 model-unverified；实际零模板/WorkRun、Agent task/Run/turn、Secret、native probe。
- 本阶段亲自执行的最终验证 1/1 通过。前两次夹具失败保留，第一次错查 agent_runs，第二次错误比较探针临时 metadata；原数据未重造。

## 启动交接
- 必须用同原物理 userData/HOME/CLI_HOME（不复制、不移动或重建 .database-access.sqlite）。
- 精确环境及入口：evidence/launch-environment.json。
- UI：选择 **B002 离线引用（未探测、不执行）**，profileId `94866061-1896-4549-a7e8-b48f31225bc1`；目标准确 `b002-reference-fixture-only`，推理档位留空/null。
- 不点供应商刷新/Connect，不生成 AI 草稿，不执行任务、登录真实账号或调用任何实际 provider。只完成 B002 合同四区/必要校验/保存/关闭重开历史。
- App 启动会改变 DB；以下 SHA 是移交前的原状态。
- physical userData: /private/tmp/willyou-bot-development.g3HVpS/DEV15-A-B002-precondition/userData
- DB handoff SHA: 19827ba1f1fb5de985899e4446fc1fd7ca958bb74b17ff73b6a90968a0ebb1c1
- gate handoff SHA: f41322c666318be0b683ef81d53b39d21233b3935e74d3583b6cf87bc11edc64
- profile proof: f40b3a3ce3a68e3090871434ce99a704989552519a394246492f2b446a73fd36
- launch env: 241d0ff07a0d593eb5a80fc567268a9574145b6fa75570551786bb52bb158ae6

全部本人进程/数据库 lease 已释放，移交后不再碰该 userData。
