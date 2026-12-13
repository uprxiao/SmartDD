# M17 软件验证配方正式批准来源

## 已存在的授权事实

- M17 R07/R13/R15/R28 和 T2.0 的 runVerification 合同要求当前冻结产物、真实批准的命令及用例、实际独立角色和原生环境。技术方案的具体行为见 §5.4/5.5。未另行批准的工具、命令、资料范围或网络不能从计划文字推导。
- 主进程本地用户可以通过 work-controller.confirmRequirement 确认一个真实 frozen revision。botRequirementAttachmentSchema 只有名字、MIME、content{id,digest,bytes}。Plan.validation 只有 key、criterionIds、expected 和延期/文档核对选项。access.policyRef 只是策略引用请求。botPrepareWorkSchema 保存原 confirmation、plan 和 role selections，没有选择验证器或验证资料的字段。
- 项目原型 M17ConfigurationPanels.jsx:140 的「项目验证入口（合成）」有就绪、缺失、漂移、未获准等选项。prototypes/m6-codex/src/m17-config.mjs:86 只保留 state、prepId、requiredBy。未见实际项目配置、IPC、受批准附件用途或作业签发入口。
- 生产 SoftwareVerificationApprovals.preflight 收集作者自测、必要独立 QA 和最终延期回补，要求同一精确配方的授权摘要同时出现在 verified authorization 和 enforced-access。唯一上游为 QualifiedNativeRuntime.launch.inspect 的 softwareVerifications。index.ts 已实例化验证服务，但当前文档运行时从未产出软件配方。现有代码未提供给普通配置或模型的授权写途径。
- 收到配方后，原启动事务中的 registerAccepted 已封存真实环境、计划、目标、角色和配方，forAttempt 针对真实成员及当前准确 Git 目标复验。wy_work_verify_software 只接收原尝试、候选版本、预检验证项和原请求键。模型无 runner/源码/expected 配方写入口。缺批准、真执行器隔离或证据时不授予合格结果。

## F3 三票可复用材料

UIE88 已保存冻结的 D22-S1 原始独立断言、准确分票和实物前置。X/A/B 对 AC01–02 与 repair/count_label.py，Y/C/D 对 AC03–04 与 repair/batch_totals.py，Z/C/D 对 AC05–06 与 repair/stock_state.py。旧的每票作者工作树正控 2/2，空仓 0/6，隔离整合正控 6/6。这些是夹具效力证据。

作者自测可使用既有锁定 Python 容器和公开的、显式受准的各票候选相对入口。须查该入口确实运行判据，规定完全的 expected stdout/stderr/exit、输入和固定 AC 集合。候选作者测试只证明自测。若项目批准的实际团队规则为独立代码审阅，B/D 仍要各自产生对应当前候选与范围的独立判决。如果规则还要求实际独立测试，需另外由 approved observer 产生当前目标的真实报告。

F3 冻结 run_oracle.py 以单独的候选目录为参数，在同 Python 进程中直接 import 候选，test_acceptance.py 断言具体值、字典顺序、输入未变、异常类型和任意大整数。正式 python-observer 的 oracle 容器仅挂独立资料，候选与观察器由私有动态环回沟通，不能直接以原脚本作该配方。若需适配，先核准单独 launcher/observer 桥，保持原断言字节、参数与可观察行为一致。跨进程值须精确保留 bool/int、任意大整数、tuple/list、Unicode、字典顺序和具体异常；实现发生原参数变更时必须让原 AC03 的未变性检查真实有机会发现。以空树、每票正/交叉负、整合 6 AC 及行为错误对照先证运行器。即便原作者自测为 Python 容器，生产限定该 runner 仅供 author-self-test，不可作为 independent observer。

## A043/F2 可复用材料

- D21 四份冻结文档与 oracle 字节核对通过。UIES83/A043 有当前 python-observer 路径的受控回归：候选入口 repair/http_api.py，固定镜像原值，4 launcher 文件、5 observer 文件，各 SHA 固定，AC01–28 的固定 case/期望已经写在 fixture-plan.json。两次独立快照各 28/28，HTTP 200 代替应有 201 的 AC22 负控失败，AC22–28 走私有动态环回。9 个私有源文件可按之前真实 SHA 重读。原断言源码 SHA 与 D21 精确一致。
- 相同夹具先用实际、独立 Storage Git worktree 验证作者局部 6 项，并查未来 Service import 失败。那次本机 unittest 跑法没有正式作者配方回执。生产现有 defer 校验必须精确示出由另一个非前置计划票产出缺件，当前票确需独立局部测试与独立审阅，最终由独立 QA 检验所有延期编号及完整集成版。缺本票/已依赖/无人所有的缺件须真实失败或阻塞。
- UIES83 运行器取得的原始源 bytes 用测试内 Map 和随机内容 ID 配对，没通过生产 confirm/prepare/accept 接收及实际角色绑定，候选代码按历史冻结字节在新 Git 仓复建。可重用已核字节、正负前置、闭环命令和比较逻辑，不迁移旧工作、旧产物、原 author/QA 状态或测试内 Map 作为生产授权。
- F2 明确要求独立 oracle 不直接交给开发者。当前准备负责人自动收到普通需求附件，且后续 plan 候选可引用其 ID。独立验证资料需要实际的角色隔离引用或主进程专用资料入口。现行 Python observer 的 assertObserverSources 还要求 launcher/oracle 引用属于确认附件，因此确认附件 schema / 可见性或其可信资料读入口须同步接线，不能把九个独立文件上传到现有全部可见的附件后称为满足独立性。

## 最窄生产接线的判定

现有授权期望仍是具体工作确认与启动预检，未发现可直接调用的公开批准配方 API 或持久产品配置。可从现有用户确认与主进程精确保全渠道接入最小选择：公开验收/作者资料使用已经确认的结构化数据，独立资料通过正式角色范围输入，宿主只合并已核的 runner/版本、相对入口、受许可的资料摘要和精确 case/AC。配方最少保留 scope、confirmation、plan/digest、node/output、member/revision、验证项、bytes/runner、环境与原始许可。用相同准备/受理事务复核漂移，必要时在原授权界面显示隐私和执行范围。固定测试代码或项目路径不能仅凭正好出现在仓库中变成用户授权。

最低负例是模型向计划或业务附件写「已授权」不能产生配方，角色以 shell path/未批准脚本/错误 AC 替换请求不能续用，原 Work 位点或批准字节变更后既有收据不能签新执行，作者无法列举/读独立资料，实际执行结果按唯一既有键登记。A043 配方还需保证最终冻结 AC 集合与两个原层次一致，任何子用例未运行、退出未核或旧版本都不能交付。

只读取文件、源码和已归档结果，本轮没有重新运行原生模型、Docker、App 或业务 oracle。
