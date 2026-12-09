# DEV115 私有 I 资格夹具交付（执行者 A）

仅准备及离线验收。未由执行者 A 运行本轮真实 native provider、账户、网络或产品 App。不改生产、原型、Git、公共正式账；不计整条业务用例新增通过。私有源树约 43 MiB，依赖为只读使用原工作区 node_modules；所有 cache、home、SQLite、临时文件均独立，无日常凭据/账户或系统安全存储内容访问。

## 来源与冻结

DEV113 production overlay 368 路径＋已批准资产 19 路径：工作区 387/387 hash 一致；私有副本实际需要的软件源/资源 367/387 均一致，刻意未复制 NOTICE 及 19 角色文档。所缺 M12 allowlist 是 base HEAD 同 SHA 的 JSON（第一次 TS 红证保留，后补）。详 source-check-final.json；初次复算脚本只计 overlay 未加 approvedAssets 而失败，保留初版及 exit，修复计数非修改判据。

从实际冻结 DEV113 app.asar 提取 out/main/index.js 的 SHA 与 expected host-contract 相同；物理同包 process identity helper SHA 相同。详 packaged-host-check.json；这里不是执行了打包 App。Native executable 固定 DEV114 Claude Code 2.1.334 physical SHA；正式夹具运行时才实际校验、执行 --version，A 未启动该 executable。

## 控制者运行方式

私有 repo 路径：/private/tmp/wy115-qualification-a.Pz8BUm/repo。协调者准备 RUN=/private/tmp/willyou-dev115-native-qualification.R0TzxS/{preflight|live} 或该 mode 带后缀的新空根（0700）。RUN 下 runner-home、runner-tmp 私有；relay 自身 HOME/temp 独立，config.json 及 ready.json 0600，字段看 fixture schema。不可重用已存在 userData/SQLite/原 witness/原 operation。Config 只允许随机本机 token；真实供应商 Key 不进入 fixture/DB/HOME。Exact upstream 授权、relay 正文合同、请求上限、原操作未知由协调者验证，本夹具无自行直外部供应商路径。

    cd /private/tmp/wy115-qualification-a.Pz8BUm/repo
    env -i HOME="$RUN/runner-home" USERPROFILE="$RUN/runner-home" TMPDIR="$RUN/runner-tmp" WILLYOU_TEST_CACHE_DIR="$RUN/vitest-cache" PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 CI=1 WY_DEV115_CONFIG="$RUN/config.json" /Users/liubu/.local/bin/node scripts/run-tests.mjs src/main/core/agent/dev115-native-qualification.test.ts --maxWorkers=1 --reporter=json --outputFile="$RUN/vitest.json"

Main fixture SHA 1ce2e010a85fbf7daf171c83fa9edd4c75a5d9c1a1340f12fbc31f16b892a6c1；original wrapper 44256cde79309137e8b4ca6378644200752b7ffc7b39dea4d743056692b2f860。

固定 private loopback 目的；DEV114 同 egress-deny proxy 载体（127.0.0.1:9，loopback NO_PROXY），未继承环境代理。这不是 OS 网络强制控制证据。正常 production launch 保留自然压缩，无 override。

真实调用：openDbClient/runBundledMigrations → AgentService/ProviderService.connect（只限本机精确 HTTP POST，禁重定向）→ 物理 native detection/saveConfig/observeBotProfile → createAgentWorkspace.resolveQualificationLaunch/原 materializeAgentPlan 返回 → NativeProfileQualificationService.start 原键一次 → receipt/status/profileProof 和原 DB 记录。若已 verified，进一步 nativeProbeEvidenceSchema、canonical digest 与当前 profile/host/native 精确身份核对。仅 live 可以有 verified；preflight 合成 connectivity/故意拒原 native 只验接线，不能为资格。真实 qualification 也仅涵盖 host-only profile 资格，不扩大未证 native ACL/Skill/真实项目 Work 或 E。若未知不换键重发；超时 abort 等原请求。外部协调者独立核实 relay/native/physical close；wrapper exit 0 不等于 native qualification 成功。

默认 pure qualifier 不发行正式 Work。可选 runQualificationFixture(afterVerified) 同一真实 db/store/runs/agents/providerService/profileService/resources/workspace/host identity，只有实际 live verified 执行 callback，并可注册 workspace close 后、db close 前安全资源收尾；其他业务授权由协调者处理。

## A 只执行这些离线检查

- TypeScript narrow actual imports + all fixture/test sources：initial exit2（私有副本漏 base doc JSON），补同 SHA 后 final exit0、deny proxy v2 exit0、全四 fixture TS exit0。
- 普通离线 Vitest：fixture schema/host/target/port/loopback/lexical sanity 6/6 exit0，无 transport。
- 新私有真实 SQLite object graph：56 migrations；实际 helper 对当前 worker PID identity 核验成功；实际 workspace/services 构图，空 Profile unavailable/proof null；资格、Agent Task、capability run、Work run 均0。正常 close、quick_check=ok、FK=0、WAL/SHM 消失。objectgraph-safe-result.json，Vitest 1/1 exit0；测试明确禁止 transport/secret；不是 native qualification。
- Electron 测试 runner stderr 的 macOS task_name_for_pid codesign 打印不是业务判据；实际本地测试均 exit0，未启动 UI。

## 证据安全范围

本归档白名单限 fixture 源、配置模板（非运行 config）、类型检查/测试、物理包/源 SHA、安全投影/说明/归档清单。无真实 token、DB、HOME、raw native/prompt、role/method 正文、实际凭据或 request body。后续实际取证必须逐文件审阅；只考虑 profile-witness.json、launch-witness.json、driver-safe-result.json、qualification-evidence-safe.json（真 verified 才能存在；production schema 不含原页面/正文）和单独批准的安全 relay summary、physical close、exit。不得直接复制任何整个真实运行根尤其 config、relay token、raw payload、DB/sidecars、private native profile。
