# F2 生产验证配方编译复验

在独立目录使用冻结的 `/private/tmp/willyou-verification-recipes.nzhbNL8d/source` 和 UIES92 包的 Electron Node 模式运行。UIES92 的原 Work、原项目与团队、原群、原真实 App 需求确认和附件仓为唯一输入起点。每个用例复制同一闭库和同一内容仓，原文件不写入。

每个分支使用实际 BotWorkService 给该 Work 保留原规格、AC01–28、9 个 verification-only 文件和普通规格附件，添加一份原输入 JSON 并作当前稿确认。同步计划的需求修订引用与摘要，其余计划内容一致，实际计划校验无诊断。当前确认以前编译返回 null，旧确认据拒绝。

正例得到 6 条批准候选，五条作者自测和一条独立 QA。QA exact 配方摘要与 UIES92 旧绑定记录一致。两个 launcher／oracle bundle 的 9 个内容 ref、原字节和 SHA256 一致。原 AC01–28 完整且 runs=2。负责人计划材料只输出 selectors，普通附件读取仍不能读取验证配方及其脚本。未调用 runtime factory。

六个负例走相同上传、确认和真实生产编译路径。缺 QA case、缺计划验收编号、仅复验一次、直接带真内容 ID、错角色、错产物均在编译拒绝。首轮默认沙箱阻断 `uv_uptime`，实际 reviseRequirement 未完成。复验通过已有 WorkService 时钟注入槽，单调输入以私有原 DB 持久 checkpoint 为起点，没有修改或替代业务读取、确认和编译路径。

这是 I 层编译复验。App 界面和新包自身的业务入口未在本轮启动。没有模型／容器或正式 Work 受理，计划与成员取自先前已验证的独立夹具。
