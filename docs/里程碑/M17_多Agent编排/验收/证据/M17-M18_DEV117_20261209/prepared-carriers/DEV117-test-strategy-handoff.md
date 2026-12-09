# DEV117 当前 source 原生资格载体（独立测试执行者）

## 本轮准备事实

- 当前冻结 DEV116 manifest c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa，389 路径逐 SHA；相比 DEV113 只4文件变化：native-probe-contract.ts(+test)、native-probe-mcp.ts、native-profile-probe.ts。新包 ASAR c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186、exe53bf19b9660afc51991b3452e20ec7f0d5c8d9701e9135be2349a4ddb5001619、实际host f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1、helper5958e696…。
- 仅从父协调者明确授权的旧本机合成 raw 文件选择三公开 synthetic tool definitions；无其它字段/请求/raw device/token 保留。旧实际 SDK tool digest b2e38974…；新生产 MCP 只调用实际 stdio tools/list（不 tools/call、不监听）；由旧原 descriptor 精确只加两 properties description 后，与新生产真实 list 全字段一致，c6c86dd386c1e0f21a9c03c4e6445152fb6839228164cf3f3a1eab67f8dded34。签名观察−期望 -2/0/+1 和合成合同无答案泄露纯验证，expected-current-descriptors.json。
- 保留旧实际 system/base/history + 公共 header 精确前置、原 fallback 只允许同当前真实已完成三工具链/同物理 session 的完整 body 和原 scope。新增先验 exact 新 descriptor；本地 preflight 只接受旧已实证 3 exact native header variants；不从任何被拒未知请求扩大名单。同步独占 ingress，任何并发/未知保护停，闭库原失败保留；无 raw 本地请求体持久化（只安全形状/摘要）。原29纯 policy + 新33纯合同/负控全绿。Host 私有实际 source mirror，只静态源码（现成node_modules symlink，无复制巨依赖），两个 fixture TS，node typecheck exit0。
- 真实 keyless App 另独占 magpie-carrier、magpie-app-qualification；实际产品 canonical public preset magpie, http://127.0.0.1:3425/、api-key、public magpie-claude，仅该 exact local host/method/path。源真实 pure providerTargetForTool 与模型档位、profile digest/安全scope、canonical route 21项纯测试通过；CDP 2 literal + 5 dynamic syntax，无实际输入。
- 我未启动 App/CLI SDK/模型/外部服务、未读取凭据/旧活动/未知根或修改共享生产/账。实际 root 协调者独立执行并归档其实际 host preflight 和原 live connectivity unknown；本准备报告绝不计资格/A005/E/S通过。该原 unknown 后 keyless 只准新本机 preflight，final relay/driver 强制 cfg.mode=preflight，禁止新的真实外部发行。此前实际 API key App 系统授权阻塞保持，不代办 OS，不假设或声称真实安全存储。

## 私有 host I（父协调者独立实际运行，旧根不得再打开）

新独立 ROOT=/private/tmp/willyou-dev117-native-contract.WftDEX/{preflight-host-qualification 或单独明确获准的 live-host-qualification}；必须 0700。config.json 0600：mode、transport:'host-integration'、全新 identity UUID、random synthetic localToken (local-fixture- + 48hex)、model:'claude-opus-5-5'、effort:'high'、helper 当前包 exact process-identity、executable exact /Users/liubu/.local/share/claude/versions/2.1.334、hostContract/current manifest 如上、capabilityBundlesPath 当前包 Resources/capability-bundles、observeHistoricalNative:true。本轮实际原 live 连接 unknown，不再新外部；以下保留的是源码契约，不是继续授权。

qualification-carrier/qualification-host-relay.mjs 只独立拥有本机动态端口。独立 dry preflight 配置下无任何外部密钥或网络。环境清洁，准备空 runner-home/runner-tmp/test-cache/relay-home/relay-tmp 0700。真实 host root 等本机 ready 后，host-fixture/repo 内使用实际 node scripts/run-tests.mjs src/main/core/agent/dev117-native-qualification.test.ts --maxWorkers=1，env-i 指定 HOME/USERPROFILE=runner-home, TMPDIR=runner-tmp, WILLYOU_TEST_CACHE_DIR=test-cache, WY_DEV117_HOST_CONFIG=config.json, exact permitted native PATH。实际原失败/unknown 只保留、正常退出，不换键重发。测试运行仅资格；其 transient AES-GCM synthetic local cipher **不等于真实OS安全存储**。

driver normal exit 与 relay normal exit 0 后（协调者实际退出证明），python3 host-fixture/closed-host-audit.py <exact closed root>；仅新原已结束的物理 SQLite、worker PID、无holder/sidecar/port、0真实业务；然后 node qualification-carrier/build-approved-probe-contract.mjs <exact closed preflight root>。只有实际新真实本机两 READY、第三实际原stop/failed、0external/no proof、同 exact source/headers/shape/tool digest，才可独占写 approved-probe-contract-host.json；live 额外要求 exact output path + actual output SHA approvedContractSha256，同 transport。当前原 live unknown 阻止另一次外部发行。

同对象后续接口：dev117-qualification-fixture.ts 导出 runQualificationFixture(afterVerified?: (context:QualificationFixtureContext)=>Promise<void>)；仅真实新的 verified live profile 后调用同一实际 context（workspace/runs/tasks/store/agents/providerService/NativeProfileQualificationService/ResourceStore/DB 等）。默认 wrapper 从不调用。资格 carrier 永不自动转 Work/新Tool；旧 DEV116 A005 private helper 若后继经新 source/实际 proof 复验，还须新真实确定性的 Work envelope/完整25 schema与独立授权，缺则不发，不能以 qualification 模型输出代 Work。

## 当前真 App keyless LOCAL-ONLY

绝不重开旧 listener/未知根。final magpie 文件 bytes 独立冻结。准确新物理 slot 为 /private/tmp/willyou-dev117-native-contract.WftDEX/preflight-magpie-app-qualification。它必须是全新物理目录/identity、没有原 ready/relay-state/userData/evidence/profile-witness 等旧状态。旧空 listener 如占过名字，保留原物理身份/文件证据、不得清空旧根续作；协调者决定新物理 slot，或另独立新 candidate 重新固定合法新路径。

本次 config.json 同上实际包/源/模型/native helper pins；transport:'packaged-app-magpie',mode:'preflight',新UUID,localToken:'magpie-claude',port:3425,observeHistoricalNative:true。这是已存在公开 Magpie 产品机制，不是用户/API Key 存取。无真实秘密、无 OS storage action 或替身。仅系统本轮可证明3425空、exact独占bind；relay 先作本机 lsof 独立无listener核，若不空保护停，不连接/终止/替换任何现有listener。只从这个当前自有 root 运行 magpie-carrier/qualification-magpie-app-relay.mjs config.json；final SHA ffb07f5a9d157c00b946b0f6e039bfe76918b147da4bb76283ad665dbc6d7326，启动时硬拒 cfg.mode live，0外部授权。

在 run root 新空 controller-home/controller-tmp 0700，env-i HOME=controller-home USERPROFILE=controller-home TMPDIR=controller-tmp PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin WY_DEV117_MAGPIE_APP_CONFIG=config.json，使用已核 absolute Node，启动 magpie-app-qualification/app-qualification-driver.mjs --one-real-app-qualification。final driver SHA b1280dc85c7bdd4e589a65e6670f606ed7c700672baf2bcd1effe9f51c95076a；App 自己 HOME/SMARTDD_CLI_HOME/USERPROFILE=新独立 cli-home, exact PATH，所有 XDG/CODEX_HOME/CLAUDE_CONFIG_DIR/private temp 等明确本轮；真 App 进程/PID出生/包hash/userData identity 与原正常quit同步核。App 仅经真实产品创建 canonical keyless fixture Profile，实际 check once、真实原 UI 验证确认，不进行任何 OS storage or key UI。DB 只安全计数/ref absent 布尔 identity：app_secrets=0、secret_ref IS NULL，实际 offering/current profile digest。任何初始化/端口/实际工具/系统权限失证停止，不用其它路径绕过。

真实 App 一次正常退出/relay正常退出、独立物理收口后，python3 magpie-app-qualification/closed-magpie-app-audit.py <exact root>；只有实际原failed无proof、true UI/DB owner、0存储密钥与业务、0external，node magpie-carrier/build-approved-probe-contract.mjs <exact root> 生成独立当前 Magpie local-only approved shape。该输出仅结构前置，不等于实际供应商/Native资格和系统层通过；本轮实际外部原 unknown，不从此文件自动发行。

## 可归档范围

仅 prepared-carriers-safe-manifest.json 明列的静态代码、纯本机 source-derived descriptor/headers/predicate report、source/pack identity。真实 root runtime、DB/WAL/SHM、config、旧或活动 raw native/system/device/provider数据、HOME及编译 bundles不归档。父协调者另保存自身真实前置/失败/物理退出的安全投影。
